import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import api from '../../services/api';

type UserOption = {
  id: number;
  username: string;
};

export default function CreateGroupScreen() {
  const theme = useTheme();
  const [groupName, setGroupName] = useState('');
  const [users, setUsers] = useState<UserOption[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/users')
      .then(response => setUsers(response.data))
      .catch(err => setError(err instanceof Error ? err.message : 'Не удалось загрузить пользователей'))
      .finally(() => setIsLoadingUsers(false));
  }, []);

  function toggleUser(userId: number) {
    setSelectedIds(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  }

  async function handleCreate() {
    if (!groupName.trim()) {
      setError('Введите название группы');
      return;
    }

    setIsCreating(true);
    setError('');

    try {
      const response = await api.post('/chats/group', {
        name: groupName.trim(),
        memberIds: selectedIds,
      });
      router.replace(`/chat/${response.data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать группу');
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <View style={styles.content}>
        {Boolean(error) && <ThemedText style={styles.errorText}>{error}</ThemedText>}

        <ThemedText type="smallBold" style={styles.label}>
          Название группы
        </ThemedText>
        <TextInput
          value={groupName}
          onChangeText={setGroupName}
          placeholder="Введите название"
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, { color: theme.text, borderColor: theme.backgroundSelected }]}
        />

        <ThemedText type="smallBold" style={styles.label}>
          Участники
        </ThemedText>

        {isLoadingUsers ? (
          <ActivityIndicator color={theme.text} style={styles.loader} />
        ) : (
          <FlatList
            data={users}
            keyExtractor={item => String(item.id)}
            style={styles.usersList}
            renderItem={({ item }) => {
              const isSelected = selectedIds.includes(item.id);
              return (
                <Pressable
                  onPress={() => toggleUser(item.id)}
                  style={({ pressed }) => [
                    styles.userRow,
                    isSelected && { backgroundColor: theme.backgroundSelected },
                    pressed && styles.pressed,
                  ]}
                >
                  <ThemedText>{item.username}</ThemedText>
                  {isSelected && <ThemedText themeColor="textSecondary">✓</ThemedText>}
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <ThemedText themeColor="textSecondary" style={styles.emptyUsers}>
                Нет других пользователей
              </ThemedText>
            }
          />
        )}

        <Pressable
          onPress={handleCreate}
          disabled={isCreating || !groupName.trim()}
          style={({ pressed }) => [
            styles.submitButton,
            pressed && styles.pressed,
            (isCreating || !groupName.trim()) && styles.disabled,
          ]}
        >
          {isCreating ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <ThemedText style={styles.submitText}>Создать группу</ThemedText>
          )}
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: Spacing.four,
  },
  label: {
    marginBottom: Spacing.one,
    marginTop: Spacing.two,
  },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
    marginBottom: Spacing.two,
  },
  loader: {
    marginTop: Spacing.four,
  },
  usersList: {
    flex: 1,
    marginBottom: Spacing.three,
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
  errorText: {
    color: '#e5484d',
    marginBottom: Spacing.two,
    textAlign: 'center',
  },
  submitButton: {
    backgroundColor: '#208AEF',
    borderRadius: Spacing.two,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  submitText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.6,
  },
});
