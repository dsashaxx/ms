import { useEffect, useRef, useState } from 'react';

import { connectSocket, disconnectSocket, getSocket } from '../../services/socket';
import { syncPendingMessages } from '../../storage/pendingMessages';

export default function useSocket() {
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => {
    let isMounted = true;

    async function setup() {
      try {
        const socket = await connectSocket();
        if (!isMounted) return;

        socketRef.current = socket;
        setIsConnected(Boolean(socket.connected));

        const handleConnect = () => {
          setIsConnected(true);
          syncPendingMessages(socket).catch(error => {
            console.log('Ошибка синхронизации отложенных сообщений:', error.message);
          });
        };

        const handleDisconnect = () => {
          setIsConnected(false);
        };

        socket.on('connect', handleConnect);
        socket.on('disconnect', handleDisconnect);

        if (socket.connected) {
          handleConnect();
        }
      } catch (error) {
        console.log('Не удалось подключить сокет:', error.message);
      }
    }

    setup();

    return () => {
      isMounted = false;
    };
  }, []);

  function getActiveSocket() {
    return socketRef.current || getSocket();
  }

  return {
    isConnected,
    getSocket: getActiveSocket,
    disconnectSocket,
  };
}
