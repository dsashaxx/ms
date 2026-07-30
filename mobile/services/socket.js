import { io } from 'socket.io-client';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from '../constants/config';

let socket = null;

export async function connectSocket() {
  const token = await SecureStore.getItemAsync('token');

  if (!token) {
    throw new Error('Токен авторизации отсутствует');
  }

  if (socket) {
    if (!socket.connected) {
      socket.connect();
    }

    return socket;
  }

  socket = io(API_URL, {
    auth: {
      token,
    },

    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  socket.on('connect', () => {
    console.log('Socket.IO подключён:', socket.id);
  });

  socket.on('disconnect', reason => {
    console.log('Socket.IO отключён:', reason);
  });

  socket.on('connect_error', error => {
    console.log('Ошибка Socket.IO:', error.message);
  });

  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (!socket) {
    return;
  }

  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
}