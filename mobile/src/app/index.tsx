import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { loginUser } from '../../services/auth';

export default function LoginScreen() {
  const theme = useTheme();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function handleLogin() {
    if (!login.trim() || !password) {
      setError('Заполните все поля');
      return;
    }

    setError('');
    setIsLoading(true);

    try {
      await loginUser(login.trim(), password);
      router.replace('/chats');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка входа');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ThemedView style={styles.logoBlock}>
            <ThemedText type="title" style={styles.title}>
              mes<ThemedText type="title" themeColor="text" style={styles.titleAccent}>sen</ThemedText>ger
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Добро пожаловать обратно
            </ThemedText>
          </ThemedView>

          <ThemedView type="backgroundElement" style={styles.card}>
            {Boolean(error) && (
              <ThemedText style={styles.errorText} themeColor="text">
                {error}
              </ThemedText>
            )}

            <ThemedText type="smallBold" style={styles.label}>
              Имя пользователя
            </ThemedText>
            <TextInput
              value={login}
              onChangeText={setLogin}
              placeholder="Введите username"
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, { color: theme.text, borderColor: theme.backgroundSelected }]}
            />

            <ThemedText type="smallBold" style={styles.label}>
              Пароль
            </ThemedText>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Введите пароль"
              placeholderTextColor={theme.textSecondary}
              secureTextEntry
              style={[styles.input, { color: theme.text, borderColor: theme.backgroundSelected }]}
            />

            <Pressable
              onPress={handleLogin}
              disabled={isLoading}
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.pressed,
                isLoading && styles.disabled,
              ]}
            >
              {isLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <ThemedText style={styles.submitText}>Войти</ThemedText>
              )}
            </Pressable>

            <Pressable onPress={() => router.push('/register')} style={styles.registerLink}>
              <ThemedText type="link" themeColor="textSecondary">
                Нет аккаунта? <ThemedText type="linkPrimary">Зарегистрироваться</ThemedText>
              </ThemedText>
            </Pressable>
          </ThemedView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
  },
  logoBlock: {
    alignItems: 'center',
    gap: Spacing.one,
    marginBottom: Spacing.five,
  },
  title: {
    fontSize: 34,
  },
  titleAccent: {
    fontSize: 34,
    color: '#208AEF',
  },
  card: {
    borderRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.one,
  },
  label: {
    marginTop: Spacing.two,
    marginBottom: Spacing.one,
  },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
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
    marginTop: Spacing.four,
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
  registerLink: {
    alignItems: 'center',
    marginTop: Spacing.three,
  },
});
