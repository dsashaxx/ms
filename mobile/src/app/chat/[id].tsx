import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import useSocket from '@/hooks/useSocket';
import useNetwork from '@/hooks/useNetwork';
import api from '../../../services/api';
import { getCurrentUserId } from '../../../services/auth';
import {
  getCachedMessages,
  saveCachedMessage,
  saveCachedMessages,
} from '../../../storage/database';
import { addPendingMessage } from '../../../storage/pendingMessages';

type Message = {
  id: string | number;
  chat_id: number;
  sender_id: number | null;
  sender_name?: string | null;
  sender_login?: string | null;
  text: string;
  created_at: string;
  status?: string;
};

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const chatId = Number(id);
  const theme = useTheme();
  const navigation = useNavigation();
  const { getSocket } = useSocket();
  const { isOffline } = useNetwork();

  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [text, setText] = useState('');
  const [myId, setMyId] = useState<number | null>(null);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [chatTitle, setChatTitle] = useState('Сообщения');

  const listRef = useRef<FlatList<Message>>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    getCurrentUserId().then(setMyId);
  }, []);

  const loadChatInfo = useCallback(async () => {
    try {
      const response = await api.get('/chats');
      const chat = response.data.find((item: { id: number }) => item.id === chatId);
      if (chat) {
        const title = chat.type === 'saved' ? 'Избранное' : chat.name || 'Сообщения';
        setChatTitle(title);
        navigation.setOptions({ title });
      }
    } catch (err) {
      console.log('Не удалось получить информацию о чате:', err);
    }
  }, [chatId, navigation]);

  const loadMessages = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await api.get(`/chats/${chatId}/messages`, {
        params: { limit: 50 },
      });
      setMessages(response.data);
      await saveCachedMessages(response.data);
    } catch (err) {
      console.log('Не удалось загрузить сообщения, читаем из кэша:', err);
      const cached = await getCachedMessages(chatId);
      setMessages(cached as Message[]);
    } finally {
      setIsLoading(false);
    }
  }, [chatId]);

  useEffect(() => {
    loadChatInfo();
    loadMessages();
  }, [loadChatInfo, loadMessages]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    socket.emit('join_chat', chatId);
    socket.emit('read_messages', { chatId });

    function handleNewMessage(message: Message) {
      if (Number(message.chat_id) !== chatId) return;
      setMessages(prev => [...prev, message]);
      saveCachedMessage(message).catch(() => {});
      socket.emit('read_messages', { chatId });
    }

    function handleTyping(data: { username: string; chatId: number }) {
      if (Number(data.chatId) !== chatId) return;
      setTypingUser(data.username);
    }

    function handleStopTyping(data: { username: string; chatId: number }) {
      if (Number(data.chatId) !== chatId) return;
      setTypingUser(current => (current === data.username ? null : current));
    }

    socket.on('new_message', handleNewMessage);
    socket.on('typing', handleTyping);
    socket.on('stop_typing', handleStopTyping);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('typing', handleTyping);
      socket.off('stop_typing', handleStopTyping);
    };
  }, [getSocket, chatId]);

  function handleTextChange(value: string) {
    setText(value);

    const socket = getSocket();
    if (!socket) return;

    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit('typing', { chatId });
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      isTypingRef.current = false;
      socket.emit('stop_typing', { chatId });
    }, 1500);
  }

  async function handleSend() {
    const trimmed = text.trim();
    if (!trimmed) return;

    setText('');
    isTypingRef.current = false;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    const socket = getSocket();
    socket?.emit('stop_typing', { chatId });

    if (socket?.connected) {
      socket.emit('send_message', { chatId, text: trimmed }, (ack: { ok: boolean }) => {
        if (!ack?.ok) {
          console.log('Сообщение не доставлено, сохраняем локально');
          addPendingMessage(chatId, trimmed, myId).then(pending => {
            setMessages(prev => [...prev, pending as unknown as Message]);
          });
        }
      });
    } else {
      const pending = await addPendingMessage(chatId, trimmed, myId);
      setMessages(prev => [...prev, pending as unknown as Message]);
    }
  }

  function formatTime(dateString: string) {
    const date = new Date(dateString);
    return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  function renderMessage({ item }: { item: Message }) {
    const isMine = myId !== null && Number(item.sender_id) === Number(myId);
    const isPending = item.status === 'pending';

    return (
      <View style={[styles.messageRow, isMine ? styles.messageRowMine : undefined]}>
        <View
          style={[
            styles.bubble,
            isMine
              ? { backgroundColor: '#208AEF' }
              : { backgroundColor: theme.backgroundElement },
          ]}
        >
          {!isMine && Boolean(item.sender_name) && (
            <ThemedText type="small" style={styles.senderName}>
              {item.sender_name}
            </ThemedText>
          )}
          <ThemedText style={isMine ? styles.mineText : undefined}>{item.text}</ThemedText>
          <View style={styles.bubbleFooter}>
            <ThemedText
              type="small"
              style={[styles.timeText, isMine ? styles.mineTimeText : undefined]}
            >
              {formatTime(item.created_at)}
              {isPending ? ' · отправка…' : ''}
            </ThemedText>
          </View>
        </View>
      </View>
    );
  }

  return (
    <ThemedView style={styles.container}>
      {isOffline && (
        <ThemedView style={styles.offlineBanner}>
          <ThemedText type="small" style={styles.offlineText}>
            Нет соединения — сообщения будут отправлены позже
          </ThemedText>
        </ThemedView>
      )}

      {isLoading ? (
        <ActivityIndicator style={styles.loader} color={theme.text} />
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={item => String(item.id)}
          renderItem={renderMessage}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        />
      )}

      {typingUser && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.typingIndicator}>
          {typingUser} печатает…
        </ThemedText>
      )}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.inputRow}>
          <TextInput
            value={text}
            onChangeText={handleTextChange}
            placeholder="Сообщение"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.input,
              { color: theme.text, borderColor: theme.backgroundSelected },
            ]}
            multiline
          />
          <Pressable
            onPress={handleSend}
            disabled={!text.trim()}
            style={({ pressed }) => [
              styles.sendButton,
              pressed && styles.pressed,
              !text.trim() && styles.disabled,
            ]}
          >
            <ThemedText style={styles.sendText}>↑</ThemedText>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  offlineBanner: {
    backgroundColor: '#fdf0d5',
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
  offlineText: {
    textAlign: 'center',
    color: '#8a6300',
  },
  loader: {
    marginTop: Spacing.six,
  },
  listContent: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    gap: Spacing.two,
  },
  messageRow: {
    flexDirection: 'row',
    marginBottom: Spacing.one,
  },
  messageRowMine: {
    justifyContent: 'flex-end',
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  senderName: {
    fontWeight: '700',
    marginBottom: 2,
  },
  mineText: {
    color: '#fff',
  },
  bubbleFooter: {
    alignItems: 'flex-end',
    marginTop: 2,
  },
  timeText: {
    opacity: 0.7,
  },
  mineTimeText: {
    color: '#fff',
  },
  typingIndicator: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.one,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
    maxHeight: 120,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#208AEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.5,
  },
});
