import * as SQLite from 'expo-sqlite';

let databasePromise = null;

export function getDatabase() {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync('messenger.db');
  }

  return databasePromise;
}

export async function initializeDatabase() {
  const database = await getDatabase();

  await database.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS pending_messages (
      local_id TEXT PRIMARY KEY NOT NULL,
      chat_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE IF NOT EXISTS cached_messages (
      id TEXT PRIMARY KEY NOT NULL,
      chat_id INTEGER NOT NULL,
      sender_id INTEGER,
      sender_login TEXT,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'sent'
    );
  `);
}

export async function saveCachedMessage(message) {
  const database = await getDatabase();

  const messageId =
    message.id !== undefined && message.id !== null
      ? String(message.id)
      : String(message.local_id);

  await database.runAsync(
    `
      INSERT OR REPLACE INTO cached_messages (
        id,
        chat_id,
        sender_id,
        sender_login,
        text,
        created_at,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    messageId,
    Number(message.chat_id),
    message.sender_id ? Number(message.sender_id) : null,
    message.sender_login || message.sender_name || null,
    message.text,
    message.created_at || new Date().toISOString(),
    message.status || 'sent'
  );
}

export async function saveCachedMessages(messages) {
  for (const message of messages) {
    await saveCachedMessage(message);
  }
}

export async function getCachedMessages(chatId) {
  const database = await getDatabase();

  return database.getAllAsync(
    `
      SELECT *
      FROM cached_messages
      WHERE chat_id = ?
      ORDER BY datetime(created_at) ASC
    `,
    Number(chatId)
  );
}