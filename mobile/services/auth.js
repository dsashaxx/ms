import * as SecureStore from 'expo-secure-store';
import api from './api';

export async function loginUser(login, password) {
  const response = await api.post('/auth/login', {
    login,
    password,
  });

  const { token, user } = response.data;

  if (!token) {
    throw new Error('Сервер не вернул токен');
  }

  await SecureStore.setItemAsync('token', token);

  if (user?.id !== undefined) {
    await SecureStore.setItemAsync('userId', String(user.id));
  }

  if (user?.username) {
    await SecureStore.setItemAsync('userLogin', user.username);
  }

  return response.data;
}

export async function registerUser(login, password) {
  const response = await api.post('/auth/register', {
    login,
    password,
  });

  return response.data;
}

export async function logoutUser() {
  await SecureStore.deleteItemAsync('token');
  await SecureStore.deleteItemAsync('userId');
  await SecureStore.deleteItemAsync('userLogin');
}

export async function getToken() {
  return SecureStore.getItemAsync('token');
}

export async function getCurrentUserId() {
  const value = await SecureStore.getItemAsync('userId');

  return value ? Number(value) : null;
}

export async function getCurrentUserLogin() {
  return SecureStore.getItemAsync('userLogin');
}

export async function isAuthorized() {
  const token = await getToken();
  return Boolean(token);
}