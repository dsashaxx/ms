import { getDatabase, saveCachedMessage } from './database';

export async function addPendingMessage(chatId, text, senderId) {
  const database = await getDatabase();

  const message = {
    local_id: `local-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2)}`,
    chat_id: Number(chatId),
    sender_id: senderId ? Number(senderId) : null,
    text: text.trim(),
    created_at: new Date().toISOString(),
    status: 'pending',
  };

  await database.runAsync(
    `
      INSERT INTO pending_messages (
        local_id,
        chat_id,
        text,
        created_at,
        status
      )
      VALUES (?, ?, ?, ?, ?)
    `,
    message.local_id,
    message.chat_id,
    message.text,
    message.created_at,
    message.status
  );

  await saveCachedMessage(message);

  return message;
}

export async function getPendingMessages() {
  const database = await getDatabase();

  return database.getAllAsync(`
    SELECT *
    FROM pending_messages
    WHERE status = 'pending'
    ORDER BY datetime(created_at) ASC
  `);
}

export async function removePendingMessage(localId) {
  const database = await getDatabase();

  await database.runAsync(
    `
      DELETE FROM pending_messages
      WHERE local_id = ?
    `,
    localId
  );

  await database.runAsync(
    `
      DELETE FROM cached_messages
      WHERE id = ?
    `,
    localId
  );
}

export async function syncPendingMessages(socket) {
  if (!socket?.connected) {
    return;
  }

  const pending = await getPendingMessages();

  for (const message of pending) {
    try {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Таймаут отправки сообщения'));
        }, 10000);

        socket.emit(
          'send_message',
          { chatId: message.chat_id, text: message.text },
          () => {
            clearTimeout(timeout);
            resolve();
          }
        );
      });

      await removePendingMessage(message.local_id);
    } catch (error) {
      console.log('Не удалось синхронизировать сообщение:', message.local_id, error.message);
      // Прерываем цикл — остальные попробуем при следующей синхронизации
      break;
    }
  }
}
