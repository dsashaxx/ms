import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
} from 'react-native';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { registerUser } from '../../services/auth';

export default function RegisterScreen() {
  const theme = useTheme();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function handleRegister() {
    const trimmedLogin = login.trim();

    if (!trimmedLogin || !password) {
      setError('Заполните все поля');
      return;
    }
    if (trimmedLogin.length < 3) {
      setError('Имя пользователя минимум 3 символа');
      return;
    }
    if (password.length < 6) {
      setError('Пароль минимум 6 символов');
      return;
    }
    if (password !== confirmPassword) {
      setError('Пароли не совпадают');
      return;
    }

    setError('');
    setIsLoading(true);

    try {
      await registerUser(trimmedLogin, password);
      setSuccess(true);
      setTimeout(() => {
        router.replace('/');
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка регистрации');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="subtitle" style={styles.heading}>
              Создать аккаунт
            </ThemedText>

            {Boolean(error) && (
              <ThemedText style={styles.errorText}>{error}</ThemedText>
            )}
            {success && (
              <ThemedText style={styles.successText}>
                Готово! Теперь можно войти.
              </ThemedText>
            )}

            <ThemedText type="smallBold" style={styles.label}>
              Имя пользователя
            </ThemedText>
            <TextInput
              value={login}
              onChangeText={setLogin}
              placeholder="Минимум 3 символа"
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
              placeholder="Минимум 6 символов"
              placeholderTextColor={theme.textSecondary}
              secureTextEntry
              style={[styles.input, { color: theme.text, borderColor: theme.backgroundSelected }]}
            />

            <ThemedText type="smallBold" style={styles.label}>
              Повторите пароль
            </ThemedText>
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Повторите пароль"
              placeholderTextColor={theme.textSecondary}
              secureTextEntry
              style={[styles.input, { color: theme.text, borderColor: theme.backgroundSelected }]}
            />

            <Pressable
              onPress={handleRegister}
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
                <ThemedText style={styles.submitText}>Создать аккаунт</ThemedText>
              )}
            </Pressable>

            <Pressable onPress={() => router.back()} style={styles.backLink}>
              <ThemedText type="link" themeColor="textSecondary">
                Уже есть аккаунт? <ThemedText type="linkPrimary">Войти</ThemedText>
              </ThemedText>
            </Pressable>
          </ThemedView>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.five,
  },
  card: {
    borderRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.one,
  },
  heading: {
    textAlign: 'center',
    marginBottom: Spacing.three,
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
  successText: {
    color: '#2f9e44',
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
  backLink: {
    alignItems: 'center',
    marginTop: Spacing.three,
  },
});
