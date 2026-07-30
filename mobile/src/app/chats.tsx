import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import useSocket from '@/hooks/useSocket';
import useNetwork from '@/hooks/useNetwork';
import api from '../../services/api';
import { getCurrentUserId, logoutUser } from '../../services/auth';

type Chat = {
  id: number;
  type: 'private' | 'group' | 'saved';
  name: string | null;
  avatar: string | null;
  last_message: string | null;
  last_message_at: string | null;
};

type UserOption = {
  id: number;
  username: string;
};

export default function ChatsScreen() {
  const theme = useTheme();
  const { getSocket } = useSocket();
  const { isOffline } = useNetwork();

  const [chats, setChats] = useState<Chat[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [myId, setMyId] = useState<number | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'private' | 'group'>('private');
  const [allUsers, setAllUsers] = useState<UserOption[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [groupName, setGroupName] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const loadChats = useCallback(async () => {
    try {
      const response = await api.get('/chats');
      setChats(response.data);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить чаты');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    getCurrentUserId().then(setMyId);
    loadChats();
  }, [loadChats]);

  useFocusEffect(
    useCallback(() => {
      loadChats();
    }, [loadChats])
  );

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleRefresh = () => loadChats();

    socket.on('chat_created', handleRefresh);
    socket.on('group_created', handleRefresh);
    socket.on('removed_from_group', handleRefresh);
    socket.on('chat_deleted', handleRefresh);
    socket.on('new_message', handleRefresh);

    return () => {
      socket.off('chat_created', handleRefresh);
      socket.off('group_created', handleRefresh);
      socket.off('removed_from_group', handleRefresh);
      socket.off('chat_deleted', handleRefresh);
      socket.off('new_message', handleRefresh);
    };
  }, [getSocket, loadChats]);

  async function openModal(mode: 'private' | 'group') {
    setModalMode(mode);
    setSelectedUserIds([]);
    setGroupName('');
    setIsModalOpen(true);

    try {
      const response = await api.get('/users');
      setAllUsers(response.data);
    } catch (err) {
      console.log('Не удалось загрузить пользователей:', err);
    }
  }

  function toggleUserSelection(userId: number) {
    setSelectedUserIds(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  }

  async function handleCreatePrivateChat(userId: number) {
    setIsCreating(true);
    try {
      const response = await api.post('/chats/private', { userId });
      setIsModalOpen(false);
      await loadChats();
      router.push(`/chat/${response.data.id}`);
    } catch (err) {
      console.log('Ошибка создания чата:', err);
    } finally {
      setIsCreating(false);
    }
  }

  async function handleCreateGroup() {
    if (!groupName.trim()) return;

    setIsCreating(true);
    try {
      const response = await api.post('/chats/group', {
        name: groupName.trim(),
        memberIds: selectedUserIds,
      });
      setIsModalOpen(false);
      await loadChats();
      router.push(`/chat/${response.data.id}`);
    } catch (err) {
      console.log('Ошибка создания группы:', err);
    } finally {
      setIsCreating(false);
    }
  }

  async function handleOpenSaved() {
    if (myId === null) return;
    await handleCreatePrivateChat(myId);
  }

  async function handleLogout() {
    await logoutUser();
    router.replace('/');
  }

  function formatTime(dateString: string | null) {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  function renderChatItem({ item }: { item: Chat }) {
    const title = item.type === 'saved' ? 'Избранное' : item.name || 'Без имени';

    return (
      <Pressable
        onPress={() => router.push(`/chat/${item.id}`)}
        style={({ pressed }) => [styles.chatRow, pressed && styles.pressed]}
      >
        <ThemedView type="backgroundElement" style={styles.avatar}>
          <ThemedText type="smallBold">{title.slice(0, 1).toUpperCase()}</ThemedText>
        </ThemedView>

        <View style={styles.chatInfo}>
          <View style={styles.chatTopRow}>
            <ThemedText type="smallBold" numberOfLines={1} style={styles.chatName}>
              {title}
            </ThemedText>
            {Boolean(item.last_message_at) && (
              <ThemedText type="small" themeColor="textSecondary">
                {formatTime(item.last_message_at)}
              </ThemedText>
            )}
          </View>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {item.last_message || 'Нет сообщений'}
          </ThemedText>
        </View>
      </Pressable>
    );
  }

  return (
    <ThemedView style={styles.container}>
      {isOffline && (
        <ThemedView style={styles.offlineBanner}>
          <ThemedText type="small" style={styles.offlineText}>
            Нет соединения — показаны сохранённые данные
          </ThemedText>
        </ThemedView>
      )}

      <View style={styles.headerRow}>
        <Pressable
          onPress={() => openModal('private')}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <ThemedText type="linkPrimary">+ Чат</ThemedText>
        </Pressable>
        <Pressable
          onPress={() => openModal('group')}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <ThemedText type="linkPrimary">+ Группа</ThemedText>
        </Pressable>
        <Pressable
          onPress={handleOpenSaved}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <ThemedText type="linkPrimary">Избранное</ThemedText>
        </Pressable>
        <Pressable
          onPress={handleLogout}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <ThemedText type="small" themeColor="textSecondary">
            Выйти
          </ThemedText>
        </Pressable>
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.loader} color={theme.text} />
      ) : error ? (
        <View style={styles.centerState}>
          <ThemedText themeColor="textSecondary">{error}</ThemedText>
        </View>
      ) : chats.length === 0 ? (
        <View style={styles.centerState}>
          <ThemedText themeColor="textSecondary">Пока нет чатов</ThemedText>
        </View>
      ) : (
        <FlatList
          data={chats}
          keyExtractor={item => String(item.id)}
          renderItem={renderChatItem}
          contentContainerStyle={styles.listContent}
        />
      )}

      <Modal visible={isModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <ThemedView style={styles.modalCard}>
            <ThemedText type="subtitle" style={styles.modalTitle}>
              {modalMode === 'private' ? 'Новый чат' : 'Новая группа'}
            </ThemedText>

            {modalMode === 'group' && (
              <TextInput
                value={groupName}
                onChangeText={setGroupName}
                placeholder="Название группы"
                placeholderTextColor={theme.textSecondary}
                style={[
                  styles.input,
                  { color: theme.text, borderColor: theme.backgroundSelected },
                ]}
              />
            )}

            <FlatList
              data={allUsers}
              keyExtractor={item => String(item.id)}
              style={styles.usersList}
              renderItem={({ item }) => {
                const isSelected = selectedUserIds.includes(item.id);
                return (
                  <Pressable
                    onPress={() =>
                      modalMode === 'private'
                        ? handleCreatePrivateChat(item.id)
                        : toggleUserSelection(item.id)
                    }
                    style={({ pressed }) => [
                      styles.userRow,
                      isSelected && { backgroundColor: theme.backgroundSelected },
                      pressed && styles.pressed,
                    ]}
                  >
                    <ThemedText>{item.username}</ThemedText>
                    {modalMode === 'group' && isSelected && (
                      <ThemedText themeColor="textSecondary">✓</ThemedText>
                    )}
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <ThemedText themeColor="textSecondary" style={styles.emptyUsers}>
                  Нет других пользователей
                </ThemedText>
              }
            />

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setIsModalOpen(false)}
                style={({ pressed }) => [styles.modalButton, pressed && styles.pressed]}
              >
                <ThemedText themeColor="textSecondary">Отмена</ThemedText>
              </Pressable>

              {modalMode === 'group' && (
                <Pressable
                  onPress={handleCreateGroup}
                  disabled={isCreating || !groupName.trim()}
                  style={({ pressed }) => [
                    styles.modalButton,
                    styles.modalPrimaryButton,
                    pressed && styles.pressed,
                    (isCreating || !groupName.trim()) && styles.disabled,
                  ]}
                >
                  {isCreating ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <ThemedText style={styles.modalPrimaryText}>Создать</ThemedText>
                  )}
                </Pressable>
              )}
            </View>
          </ThemedView>
        </View>
      </Modal>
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
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  headerButton: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  pressed: {
    opacity: 0.6,
  },
  loader: {
    marginTop: Spacing.six,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  listContent: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.six,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#00000015',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatInfo: {
    flex: 1,
    gap: 2,
  },
  chatTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chatName: {
    flex: 1,
    marginRight: Spacing.two,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: '#00000066',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  modalCard: {
    borderRadius: Spacing.four,
    padding: Spacing.four,
    maxHeight: '80%',
    gap: Spacing.two,
  },
  modalTitle: {
    fontSize: 20,
    marginBottom: Spacing.two,
  },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
    marginBottom: Spacing.two,
  },
  usersList: {
    maxHeight: 260,
  },
  userRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.two,
  },
  emptyUsers: {
    textAlign: 'center',
    paddingVertical: Spacing.three,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  modalButton: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
  },
  modalPrimaryButton: {
    backgroundColor: '#208AEF',
    minWidth: 90,
    alignItems: 'center',
  },
  modalPrimaryText: {
    color: '#fff',
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.6,
  },
});
