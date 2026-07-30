const jwt = require("jsonwebtoken");
const pool = require("../db");

const ALLOWED_MESSAGE_TYPES = [
  "text",
  "image",
  "video",
  "audio",
  "video_note"
];

module.exports = function setupSocket(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error("Токен не передан"));
    }

    try {
      const payload = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      socket.user = payload;
      next();
    } catch {
      next(new Error("Недействительный токен"));
    }
  });

  io.on("connection", async (socket) => {
    console.log(
      `Пользователь подключился: ${socket.user.username}`
    );

    socket.join(`user:${socket.user.id}`);

    try {
      const { rows } = await pool.query(
        `
        SELECT chat_id
        FROM chat_members
        WHERE user_id = $1
        `,
        [socket.user.id]
      );

      rows.forEach((row) => {
        socket.join(`chat:${row.chat_id}`);
      });
    } catch (err) {
      console.error("Ошибка подписки на чаты:", err);
    }

    socket.on("join_chat", async ({ chatId }) => {
      const id = Number(chatId);

      if (!Number.isInteger(id) || id <= 0) {
        return socket.emit("chat_error", {
          message: "Некорректный ID чата"
        });
      }

      try {
        const member = await pool.query(
          `
          SELECT 1
          FROM chat_members
          WHERE chat_id = $1
          AND user_id = $2
          `,
          [id, socket.user.id]
        );

        if (!member.rows.length) {
          return socket.emit("chat_error", {
            message: "Нет доступа к этому чату"
          });
        }

        socket.join(`chat:${id}`);
      } catch (err) {
        console.error("Ошибка входа в чат:", err);

        socket.emit("chat_error", {
          message: "Ошибка входа в чат"
        });
      }
    });

    socket.on("send_message", async (data = {}) => {
      console.log("SEND_MESSAGE:", data);
      const id = Number(data.chatId);

      if (!Number.isInteger(id) || id <= 0) {
        return socket.emit("chat_error", {
          message: "Некорректный ID чата"
        });
      }

      const type = data.type || "text";
      const text = String(data.text || "").trim();

      const mediaUrl = data.mediaUrl || null;
      const thumbnailUrl = data.thumbnailUrl || null;

      const duration = data.duration
        ? Number(data.duration)
        : null;

      const width = data.width
        ? Number(data.width)
        : null;

      const height = data.height
        ? Number(data.height)
        : null;

      const fileSize = data.fileSize
        ? Number(data.fileSize)
        : null;

      if (!ALLOWED_MESSAGE_TYPES.includes(type)) {
        return socket.emit("chat_error", {
          message: "Некорректный тип сообщения"
        });
      }

      if (type === "text" && !text) {
        return;
      }

      if (type !== "text" && !mediaUrl) {
        return socket.emit("chat_error", {
          message: "Файл сообщения не загружен"
        });
      }

      try {
        const member = await pool.query(
          `
          SELECT 1
          FROM chat_members
          WHERE chat_id = $1
          AND user_id = $2
          `,
          [id, socket.user.id]
        );

        if (!member.rows.length) {
          return socket.emit("chat_error", {
            message: "Нет доступа"
          });
        }

        const result = await pool.query(
          `
          INSERT INTO messages
          (
            chat_id,
            sender_id,
            text,
            type,
            media_url,
            thumbnail_url,
            duration,
            width,
            height,
            file_size,
            is_read
          )
          VALUES
          (
            $1,
            $2,
            $3,
            $4,
            $5,
            $6,
            $7,
            $8,
            $9,
            $10,
            FALSE
          )
          RETURNING
            id,
            chat_id,
            sender_id,
            text,
            type,
            media_url,
            thumbnail_url,
            duration,
            width,
            height,
            file_size,
            created_at,
            is_read
          `,
          [
            id,
            socket.user.id,
            text || null,
            type,
            mediaUrl,
            thumbnailUrl,
            duration,
            width,
            height,
            fileSize
          ]
        );

        const message = {
          ...result.rows[0],
          sender_name: socket.user.username
        };

        io.to(`chat:${id}`).emit(
          "new_message",
          message
        );
      } catch (err) {
        console.error(
          "Ошибка отправки сообщения:",
          err
        );

        socket.emit("chat_error", {
          message: "Ошибка при отправке сообщения"
        });
      }
    });

    socket.on("read_messages", async ({ chatId }) => {
      const id = Number(chatId);

      if (!Number.isInteger(id) || id <= 0) {
        return;
      }

      try {
        const member = await pool.query(
          `
          SELECT 1
          FROM chat_members
          WHERE chat_id = $1
          AND user_id = $2
          `,
          [id, socket.user.id]
        );

        if (!member.rows.length) {
          return;
        }

        const unread = await pool.query(
          `
          SELECT DISTINCT sender_id
          FROM messages
          WHERE chat_id = $1
          AND sender_id != $2
          AND is_read = FALSE
          `,
          [id, socket.user.id]
        );

        await pool.query(
          `
          UPDATE messages
          SET is_read = TRUE
          WHERE chat_id = $1
          AND sender_id != $2
          AND is_read = FALSE
          `,
          [id, socket.user.id]
        );

        unread.rows.forEach((row) => {
          io.to(`user:${row.sender_id}`).emit(
            "messages_read",
            {
              chatId: id
            }
          );
        });
      } catch (err) {
        console.error(
          "Ошибка отметки прочтения:",
          err
        );
      }
    });

    socket.on("typing", async ({ chatId }) => {
      const id = Number(chatId);

      if (!Number.isInteger(id) || id <= 0) {
        return;
      }

      try {
        const member = await pool.query(
          `
          SELECT 1
          FROM chat_members
          WHERE chat_id = $1
          AND user_id = $2
          `,
          [id, socket.user.id]
        );

        if (!member.rows.length) {
          return;
        }

        socket.to(`chat:${id}`).emit("typing", {
          username: socket.user.username,
          chatId: id
        });
      } catch (err) {
        console.error("Ошибка typing:", err);
      }
    });

    socket.on("stop_typing", async ({ chatId }) => {
      const id = Number(chatId);

      if (!Number.isInteger(id) || id <= 0) {
        return;
      }

      try {
        const member = await pool.query(
          `
          SELECT 1
          FROM chat_members
          WHERE chat_id = $1
          AND user_id = $2
          `,
          [id, socket.user.id]
        );

        if (!member.rows.length) {
          return;
        }

        socket
          .to(`chat:${id}`)
          .emit("stop_typing", {
            username: socket.user.username,
            chatId: id
          });
      } catch (err) {
        console.error(
          "Ошибка stop_typing:",
          err
        );
      }
    });

    socket.on("disconnect", () => {
      console.log(
        `Пользователь отключился: ${socket.user.username}`
      );
    });
  });
};