import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import api from '../../../services/api';
import { getCurrentUserId } from '../../../services/auth';

type Member = {
  id: number;
  username: string;
  avatar: string | null;
  role: 'admin' | 'member';
};

type UserOption = {
  id: number;
  username: string;
};

export default function GroupMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const chatId = Number(id);
  const theme = useTheme();

  const [members, setMembers] = useState<Member[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [myId, setMyId] = useState<number | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [allUsers, setAllUsers] = useState<UserOption[]>([]);
  const [isAdding, setIsAdding] = useState(false);

  const loadMembers = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await api.get(`/chats/${chatId}/members`);
      setMembers(response.data);
    } catch (err) {
      console.log('Не удалось загрузить участников:', err);
    } finally {
      setIsLoading(false);
    }
  }, [chatId]);

  useEffect(() => {
    getCurrentUserId().then(setMyId);
    loadMembers();
  }, [loadMembers]);

  const myRole = members.find(member => member.id === myId)?.role;
  const isAdmin = myRole === 'admin';

  async function openAddModal() {
    setIsAddModalOpen(true);
    try {
      const response = await api.get('/users');
      const memberIds = new Set(members.map(member => member.id));
      setAllUsers(response.data.filter((user: UserOption) => !memberIds.has(user.id)));
    } catch (err) {
      console.log('Не удалось загрузить пользователей:', err);
    }
  }

  async function handleAddMember(userId: number) {
    setIsAdding(true);
    try {
      await api.post(`/chats/${chatId}/members`, { userId });
      setIsAddModalOpen(false);
      await loadMembers();
    } catch (err) {
      Alert.alert('Ошибка', err instanceof Error ? err.message : 'Не удалось добавить участника');
    } finally {
      setIsAdding(false);
    }
  }

  function handleRemoveMember(member: Member) {
    Alert.alert(
      'Удалить участника',
      `Удалить ${member.username} из группы?`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`/chats/${chatId}/members/${member.id}`);
              await loadMembers();
            } catch (err) {
              Alert.alert(
                'Ошибка',
                err instanceof Error ? err.message : 'Не удалось удалить участника'
              );
            }
          },
        },
      ]
    );
  }

  function renderMember({ item }: { item: Member }) {
    const canRemove = isAdmin && item.id !== myId;

    return (
      <View style={styles.memberRow}>
        <ThemedView type="backgroundElement" style={styles.avatar}>
          <ThemedText type="smallBold">{item.username.slice(0, 1).toUpperCase()}</ThemedText>
        </ThemedView>

        <View style={styles.memberInfo}>
          <ThemedText type="smallBold">{item.username}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {item.role === 'admin' ? 'Администратор' : 'Участник'}
          </ThemedText>
        </View>

        {canRemove && (
          <Pressable
            onPress={() => handleRemoveMember(item)}
            style={({ pressed }) => [styles.removeButton, pressed && styles.pressed]}
          >
            <ThemedText style={styles.removeText}>Удалить</ThemedText>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <ThemedView style={styles.container}>
      {isAdmin && (
        <Pressable
          onPress={openAddModal}
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
        >
          <ThemedText type="linkPrimary">+ Добавить участника</ThemedText>
        </Pressable>
      )}

      {isLoading ? (
        <ActivityIndicator style={styles.loader} color={theme.text} />
      ) : (
        <FlatList
          data={members}
          keyExtractor={item => String(item.id)}
          renderItem={renderMember}
          contentContainerStyle={styles.listContent}
        />
      )}

      <Modal visible={isAddModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <ThemedView style={styles.modalCard}>
            <ThemedText type="subtitle" style={styles.modalTitle}>
              Добавить участника
            </ThemedText>

            <FlatList
              data={allUsers}
              keyExtractor={item => String(item.id)}
              style={styles.usersList}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => handleAddMember(item.id)}
                  disabled={isAdding}
                  style={({ pressed }) => [styles.userRow, pressed && styles.pressed]}
                >
                  <ThemedText>{item.username}</ThemedText>
                </Pressable>
              )}
              ListEmptyComponent={
                <ThemedText themeColor="textSecondary" style={styles.emptyUsers}>
                  Некого добавить
                </ThemedText>
              }
            />

            <Pressable
              onPress={() => setIsAddModalOpen(false)}
              style={({ pressed }) => [styles.modalCloseButton, pressed && styles.pressed]}
            >
              <ThemedText themeColor="textSecondary">Закрыть</ThemedText>
            </Pressable>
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
  addButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  loader: {
    marginTop: Spacing.six,
  },
  listContent: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.four,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#00000015',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberInfo: {
    flex: 1,
    gap: 2,
  },
  removeButton: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  removeText: {
    color: '#e5484d',
  },
  pressed: {
    opacity: 0.7,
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
    maxHeight: '70%',
    gap: Spacing.two,
  },
  modalTitle: {
    fontSize: 20,
    marginBottom: Spacing.two,
  },
  usersList: {
    maxHeight: 280,
  },
  userRow: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
  },
  emptyUsers: {
    textAlign: 'center',
    paddingVertical: Spacing.three,
  },
  modalCloseButton: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
    marginTop: Spacing.two,
  },
});
