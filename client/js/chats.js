const token = localStorage.getItem('token');
const me    = JSON.parse(localStorage.getItem('user') || 'null');

if (!token || !me) window.location.href = '/';

let currentChatId   = null;
let currentChatType = null;
let oldestMessageId = null;
let hasMore         = true;
let modalMode       = 'private';
let allUsers        = [];
let typingTimer     = null;
let unreadCounts    = {};
let voiceRecorder = null;
let voiceChunks = [];
let voiceStream = null;

let videoNoteRecorder = null;
let videoNoteChunks = [];
let videoNoteStream = null;

const myAvatar = document.getElementById("my-avatar");
const myUsername = document.getElementById("my-username");
const avatarInput = document.getElementById("avatarInput");

if (myAvatar && myUsername) {
  myUsername.textContent = me.username;

  showMyAvatar();

  myAvatar.style.cursor = "pointer";
  myAvatar.title = "Изменить аватар";
  myAvatar.addEventListener("click", function() {
    if (avatarInput) {
      avatarInput.click();
    }
  });
}

if (avatarInput) {
  avatarInput.addEventListener("change", uploadAvatar);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  return res;
}

const socket = io({ auth: { token } });
socket.on('connect', () => console.log('Socket подключён'));
socket.on('connect_error', (err) => console.error('Socket ошибка:', err.message));
socket.on('chat_error', (data) => {
  console.error('Ошибка чата:', data?.message);
  alert(data?.message || 'Произошла ошибка');
});


socket.on("group_created", async function(group) {
  console.log("Добавлена новая группа:", group.name);
  socket.emit("join_chat", {
    chatId: group.id
  });

  await loadChats();
});

socket.on("chat_created", async function(chat) {
  console.log("Добавлен новый личный чат:", chat.id);
  socket.emit("join_chat", {
    chatId: chat.id
  });

  await loadChats();
});
socket.on('removed_from_group', async function(data) {
  const removedChatId = Number(data.chatId);

  console.log(
    'Пользователь удалён из группы:',
    removedChatId
  );

  const chatItem = document.getElementById(
    `chat-item-${removedChatId}`
  );

  if (chatItem) {
    chatItem.remove();
  }

  delete unreadCounts[removedChatId];

  if (Number(currentChatId) === removedChatId) {
    currentChatId = null;
    currentChatType = null;
    oldestMessageId = null;
    hasMore = true;

    document.getElementById('chat-area').innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">
          <svg
            width="28"
            height="28"
            fill="none"
            stroke="var(--muted)"
            stroke-width="1.5"
            viewBox="0 0 24 24"
          >
            <path
              d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
            />
          </svg>
        </div>

        <p>Вы были удалены из группы</p>
      </div>
    `;
  }

  await loadChats();
});
socket.on('avatar_updated', async function(data) {
  console.log('Аватар обновлён:', data.username);

  if (Number(data.userId) === Number(me.id)) {
    me.avatar = data.avatar;

    localStorage.setItem(
      'user',
      JSON.stringify(me)
    );

    showMyAvatar();
  }

  await loadChats();

  if (currentChatType === 'group' && currentChatId) {
    const membersModal =
      document.getElementById('members-modal');

    if (
      membersModal &&
      membersModal.classList.contains('open')
    ) {
      await loadMembers();
    }
  }
});

socket.on('new_message', function(msg) {
  const isCurrentChat =
    Number(msg.chat_id) === Number(currentChatId);

  const isMyMessage =
    Number(msg.sender_id) === Number(me.id);

  if (isCurrentChat) {
    appendMessage(msg);
    scrollToBottom();

    if (!isMyMessage) {
      socket.emit('read_messages', {
        chatId: currentChatId
      });
    }
  } else if (!isMyMessage) {
    unreadCounts[msg.chat_id] =
      (unreadCounts[msg.chat_id] || 0) + 1;

    updateUnreadBadge(msg.chat_id);
  }

  updateChatPreview(

    msg.chat_id,
  
    msg.text,
  
    msg.type
  
  );

});

socket.on('messages_read', ({ chatId }) => {
  if (Number(chatId) === Number(currentChatId)) {
    document.querySelectorAll('.msg-read-status').forEach(el => {
      el.textContent = '✓✓';
      el.style.color = 'rgba(255,255,255,1)';
      el.title = 'Прочитано';
    });
  }
});
socket.on('typing', ({ username, chatId }) => {
  if (Number(chatId) !== Number(currentChatId)) return;
  const el = document.getElementById('typing-indicator');
  if (el) {
    el.textContent = `${username} печатает...`;
    el.style.display = 'block';
  }
});

socket.on('stop_typing', ({ chatId }) => {
  if (Number(chatId) !== Number(currentChatId)) return;
  const el = document.getElementById('typing-indicator');
  if (el) el.style.display = 'none';
});
socket.on("chat_deleted", async function(data) {
  const deletedChatId = Number(data.chatId);

  console.log(
    "Удалён чат:",
    deletedChatId
  );
  const chatItem = document.getElementById(
    "chat-item-" + deletedChatId
  );

  if (chatItem) {
    chatItem.remove();
  }
  if (
    Number(currentChatId) === deletedChatId
  ) {
    currentChatId = null;
    currentChatType = null;
    oldestMessageId = null;
    hasMore = true;

    document.getElementById("chat-area").innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">
          <svg
            width="28"
            height="28"
            fill="none"
            stroke="var(--muted)"
            stroke-width="1.5"
            viewBox="0 0 24 24"
          >
            <path
              d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
            />
          </svg>
        </div>

        <p>Чат был удалён</p>
      </div>
    `;
  }
  await loadChats();
});
function updateUnreadBadge(chatId) {
  const item = document.getElementById(`chat-item-${chatId}`);
  if (!item) return;

  let badge = item.querySelector('.unread-badge');
  const count = unreadCounts[chatId] || 0;

  if (count > 0) {
    if (!badge) {
      badge = document.createElement('div');
      badge.className = 'unread-badge';
      badge.style.cssText = 'min-width:18px;height:18px;background:var(--primary);color:#fff;border-radius:9px;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 5px;margin-left:auto;flex-shrink:0;';
      item.querySelector('.chat-item-top').appendChild(badge);
    }
    badge.textContent = count > 99 ? '99+' : count;
  } else {
    if (badge) badge.remove();
  }
}

async function loadChats() {
  const res  = await api('/chats');
  const data = await res.json();
  const list = document.getElementById('chat-list');

  if (!data.length) {
    list.innerHTML = '<div style="padding:24px 16px;color:var(--muted);text-align:center;font-size:13px">Нет чатов — создайте первый</div>';
    return;
  }

  list.innerHTML = data.map(chat => {
    const isSaved = chat.type === 'saved';
    const isGroup = chat.type === 'group';
    const initial = isSaved ? '★' : (chat.name || '?')[0].toUpperCase();
    const avatarClass = isSaved ? 'saved' : isGroup ? 'group' : '';
    const displayName = isSaved ? 'Избранное' : (chat.name || 'Без названия');
    return `
      <div class="chat-item" id="chat-item-${chat.id}" onclick="openChat(${chat.id}, '${escHtml(displayName)}', '${chat.type}')">
        <div class="chat-item-top">
          <div class="chat-avatar ${avatarClass}">${chat.avatar && chat.type === "private"? `<img src="${chat.avatar}" alt="Аватар" >` : initial}</div>
          <div class="chat-item-name">${escHtml(displayName)}</div>
          ${isGroup ? '<span class="chat-type-badge">группа</span>' : ''}
          ${isSaved ? '<span class="chat-type-badge">заметки</span>' : ''}
        </div>
        <div class="chat-item-preview">${escHtml(chat.last_message || 'Нет сообщений')}</div>
      </div>
    `;
  }).join('');
}
function updateChatPreview(chatId, text, type = "text") {
  const el = document.querySelector(
    `#chat-item-${chatId} .chat-item-preview`
  );

  if (!el) return;

  const previews = {
    image: "📷 Фотография",
    video: "🎬 Видео",
    audio: "🎤 Голосовое сообщение",
    video_note: "⭕ Видеосообщение"
  };

  el.textContent = previews[type] || text || "Сообщение";
}

async function openChat(chatId, chatName, chatType) {
  currentChatId   = Number(chatId);
  currentChatType = chatType || null;
  oldestMessageId = null;
  hasMore         = true;
  const sidebar = document.querySelector('.sidebar');

  const chatArea = document.getElementById('chat-area');

  if (window.innerWidth <= 700) {

    sidebar.classList.add('mobile-hidden');

    chatArea.classList.add('mobile-open');

  }
  unreadCounts[chatId] = 0;
  updateUnreadBadge(chatId);

  document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
  const activeItem = document.getElementById(`chat-item-${chatId}`);
  if (activeItem) activeItem.classList.add('active');

  socket.emit('join_chat', { chatId: currentChatId });
  socket.emit('read_messages', { chatId: currentChatId });

  const membersBtn = chatType === 'group' ? `
    <button onclick="openMembersModal()" style="width:34px;height:34px;border:1px solid var(--border);background:var(--bg);border-radius:8px;cursor:pointer;display:flex;align-items:center;justify-content:center;color:var(--muted);" title="Участники">
      <svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
    </button>
  ` : '';

  document.getElementById('chat-area').innerHTML = `
  <div class="chat-header">
    <button
      class="mobile-back-btn"
      onclick="closeChatMobile()"
      title="Назад"
    >
      <svg
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        viewBox="0 0 24 24"
      >
        <polyline points="15 18 9 12 15 6"/>
      </svg>
    </button>

    <div class="chat-avatar">
      ${escHtml(chatName || '?')[0].toUpperCase()}
    </div>

    <div style="flex:1;min-width:0;">
      <div style="font-size:15px;font-weight:700;color:var(--text);">
        ${escHtml(chatName)}
      </div>
    </div>

    ${membersBtn}

    <button
      onclick="openSearch()"
      class="icon-btn"
      title="Поиск"
    >
      <svg
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        viewBox="0 0 24 24"
      >
        <circle cx="11" cy="11" r="8"/>
        <line x1="21" y1="21" x2="16.65" y2="16.65"/>
      </svg>
    </button>
  </div>

  <div
    id="search-bar"
    style="
      display:none;
      align-items:center;
      gap:8px;
      padding:8px 16px;
      background:var(--surface);
      border-bottom:1px solid var(--border);
    "
  >
    <input
      id="search-input"
      type="text"
      placeholder="Поиск по сообщениям..."
      onkeydown="if(event.key==='Enter'){event.preventDefault();searchMessages();}"
      style="
        flex:1;
        border:1px solid var(--border);
        border-radius:8px;
        padding:6px 10px;
        font-size:13px;
        background:var(--bg);
        color:var(--text);
      "
    >
    <button
      onclick="searchMessages()"
      class="icon-btn"
      title="Найти"
    >
      <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
    </button>
    <button
      onclick="clearSearch()"
      class="icon-btn"
      title="Закрыть"
    >
      ✕
    </button>
  </div>

  <div id="search-results"></div>

  <div
  id="messages-container"
  class="messages-container"
  onscroll="handleScroll()"
></div>

  <div
    id="typing-indicator"
    style="
      min-height:20px;
      padding:0 18px 4px;
      font-size:12px;
      color:var(--muted);
    "
  ></div>

  <div
    id="recording-status"
    class="recording-status"
  ></div>

  <div class="message-input-panel">
    <input
      id="media-input"
      type="file"
      accept="image/*,video/*"
      hidden
      onchange="handleMediaSelected(event)"
    >

    <button
      type="button"
      class="media-action-btn"
      onclick="document.getElementById('media-input').click()"
      title="Отправить фото или видео"
    >
      <svg
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        viewBox="0 0 24 24"
      >
        <path d="M21.44 11.05 12.25 20.24a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
      </svg>
    </button>

    <button
      type="button"
      id="voice-record-btn"
      class="media-action-btn"
      onclick="toggleVoiceRecording()"
      title="Записать голосовое сообщение"
    >
      <svg
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        viewBox="0 0 24 24"
      >
        <rect x="9" y="2" width="6" height="11" rx="3"/>
        <path d="M5 10a7 7 0 0 0 14 0"/>
        <path d="M12 17v5"/>
        <path d="M8 22h8"/>
      </svg>
    </button>

    <button
      type="button"
      id="video-note-btn"
      class="media-action-btn"
      onclick="toggleVideoNoteRecording()"
      title="Записать видеокружок"
    >
      <svg
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        viewBox="0 0 24 24"
      >
        <circle cx="12" cy="12" r="9"/>
        <circle cx="12" cy="12" r="3"/>
      </svg>
    </button>

    <textarea
      id="msg-input"
      class="message-textarea"
      placeholder="Написать сообщение..."
      rows="1"
      onkeydown="handleMsgKey(event)"
      oninput="handleTyping(event)"
    ></textarea>

    <button
      type="button"
      class="send-message-btn"
      onclick="sendMessage()"
      title="Отправить"
    >
      <svg
        width="16"
        height="16"
        fill="none"
        stroke="#fff"
        stroke-width="2.5"
        viewBox="0 0 24 24"
      >
        <line x1="22" y1="2" x2="11" y2="13"/>
        <polygon points="22 2 15 22 11 13 2 9 22 2"/>
      </svg>
    </button>
  </div>
`;

  await loadMessages();
  document.getElementById('msg-input').focus();
}

async function loadMessages(prepend = false) {
  if (!hasMore && prepend) return;

  const url = oldestMessageId
    ? `/chats/${currentChatId}/messages?limit=30&before=${oldestMessageId}`
    : `/chats/${currentChatId}/messages?limit=30`;

  const res  = await api(url);
  const msgs = await res.json();
  const container = document.getElementById('messages-container');

  if (!msgs.length) {
    hasMore = false;
    if (!prepend) container.innerHTML = '<div style="text-align:center;color:var(--muted);font-size:13px;padding:20px 0;">Нет сообщений — напишите первым!</div>';
    return;
  }
  if (msgs.length < 30) hasMore = false;
  oldestMessageId = msgs[0].id;

  if (prepend) {
    const prevHeight = container.scrollHeight;
    const btn = document.getElementById('load-more-btn');
    if (btn) btn.remove();
    if (hasMore) container.prepend(makeLoadMoreBtn());
    msgs.forEach(m => {
      const el  = createMessageEl(m);
      const ref = container.children[hasMore ? 1 : 0];
      ref ? container.insertBefore(el, ref) : container.appendChild(el);
    });
    container.scrollTop = container.scrollHeight - prevHeight;
  } else {
    container.innerHTML = '';
    if (hasMore) container.appendChild(makeLoadMoreBtn());
    msgs.forEach(m => container.appendChild(createMessageEl(m)));
    scrollToBottom();
  }
}
function showMyAvatar() {
  if (!myAvatar) {
    return;
  }

  if (me.avatar) {
    myAvatar.innerHTML = `
      <img
        src="${me.avatar}"
        alt="Аватар"
        style="
          width: 100%;
          height: 100%;
          border-radius: 50%;
          object-fit: cover;
        "
      >
    `;
  } else {
    myAvatar.textContent =
      me.username[0].toUpperCase();
  }
}
function makeLoadMoreBtn() {
  const btn = document.createElement('button');
  btn.id = 'load-more-btn';
  btn.textContent = 'Загрузить ещё';
  btn.style.cssText = 'align-self:center;padding:6px 16px;background:var(--surface);border:1px solid var(--border);border-radius:20px;font-size:12px;cursor:pointer;color:var(--muted);margin-bottom:8px;';
  btn.onclick = () => loadMessages(true);
  return btn;
}

function createMessageEl(msg) {
  const isMine =
    Number(msg.sender_id) === Number(me.id);

  const div = document.createElement('div');

  div.style.cssText = `
    display:flex;
    flex-direction:column;
    align-items:${isMine ? 'flex-end' : 'flex-start'};
  `;

  div.dataset.messageId = msg.id;

  const messageType = msg.type || 'text';
  const content = createMessageContent(msg, messageType);

  div.innerHTML = `
    ${
      !isMine
        ? `
          <div
            style="
              font-size:11px;
              font-weight:600;
              color:var(--primary);
              margin-bottom:3px;
              padding-left:4px;
            "
          >
            ${escHtml(msg.sender_name || '')}
          </div>
        `
        : ''
    }

    <div
      style="
        max-width:${messageType === 'video_note' ? '260px' : '65%'};
        padding:${messageType === 'video_note' ? '4px' : '10px 14px'};
        border-radius:${
          messageType === 'video_note'
            ? '50%'
            : isMine
              ? '16px 16px 4px 16px'
              : '16px 16px 16px 4px'
        };
        background:${
          messageType === 'video_note'
            ? 'transparent'
            : isMine
              ? 'var(--primary)'
              : 'var(--surface)'
        };
        color:${isMine ? '#fff' : 'var(--text)'};
        font-size:14px;
        line-height:1.5;
        border:${
          messageType === 'video_note' || isMine
            ? 'none'
            : '1px solid var(--border)'
        };
        overflow:hidden;
      "
    >
      ${content}

      <div
        style="
          font-size:10px;
          opacity:.7;
          margin-top:4px;
          text-align:right;
          display:flex;
          align-items:center;
          justify-content:flex-end;
          gap:6px;
          color:${messageType === 'video_note' ? 'var(--muted)' : 'inherit'};
        "
      >
        <span>${formatTime(msg.created_at)}</span>

        ${
          isMine
            ? `
              <span
                class="msg-read-status"
                style="
                  color:${
                    messageType === 'video_note'
                      ? 'var(--muted)'
                      : msg.is_read
                        ? 'rgba(255,255,255,1)'
                        : 'rgba(255,255,255,0.5)'
                  };
                "
                title="${msg.is_read ? 'Прочитано' : 'Доставлено'}"
              >
                ${msg.is_read ? '✓✓' : '✓'}
              </span>

              <span
                onclick="deleteMessage(${msg.id})"
                style="cursor:pointer;opacity:.7;font-size:10px;"
                title="Удалить"
              >
                ✕
              </span>
            `
            : ''
        }
      </div>
    </div>
  `;

  return div;
}
function createMessageContent(msg, type) {
  const mediaUrl = msg.media_url
    ? escHtml(msg.media_url)
    : '';

  if (type === 'image') {
    return `
      <img
        src="${mediaUrl}"
        alt="Фотография"
        onclick="window.open('${mediaUrl}', '_blank')"
        style="
          display:block;
          width:100%;
          max-width:420px;
          max-height:420px;
          object-fit:cover;
          border-radius:10px;
          cursor:pointer;
        "
      >

      ${
        msg.text
          ? `<div style="margin-top:7px">${escHtml(msg.text)}</div>`
          : ''
      }
    `;
  }

  if (type === 'video') {
    return `
      <video
        src="${mediaUrl}"
        controls
        playsinline
        preload="metadata"
        style="
          display:block;
          width:100%;
          max-width:420px;
          max-height:420px;
          border-radius:10px;
          background:#000;
        "
      ></video>

      ${
        msg.text
          ? `<div style="margin-top:7px">${escHtml(msg.text)}</div>`
          : ''
      }
    `;
  }

  if (type === 'audio') {
    return `
      <audio
        src="${mediaUrl}"
        controls
        preload="metadata"
        style="
          display:block;
          width:260px;
          max-width:100%;
        "
      ></audio>
    `;
  }

  if (type === 'video_note') {
    return `
      <video
        src="${mediaUrl}"
        controls
        playsinline
        preload="metadata"
        style="
          display:block;
          width:220px;
          height:220px;
          border-radius:50%;
          object-fit:cover;
          background:#000;
        "
      ></video>
    `;
  }

  return escHtml(msg.text || '');
}

function appendMessage(msg) {
  const container = document.getElementById('messages-container');
  if (!container) return;
  container.appendChild(createMessageEl(msg));
}

function sendMessage() {
  const input = document.getElementById('msg-input');
  const text = input.value.trim();

  if (!text || !currentChatId) {
    return;
  }

  socket.emit('send_message', {
    chatId: currentChatId,
    type: 'text',
    text
  });

  socket.emit('stop_typing', {
    chatId: currentChatId
  });

  clearTimeout(typingTimer);

  input.value = '';
  input.style.height = 'auto';
}

function handleTyping(e) {
  autoResize(e.target);
  if (!currentChatId) return;
  socket.emit('typing', { chatId: currentChatId });
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    socket.emit('stop_typing', { chatId: currentChatId });
  }, 2000);
}

function handleMsgKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
}

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

function handleScroll() {
  const c = document.getElementById('messages-container');
  if (c && c.scrollTop < 60 && hasMore) loadMessages(true);
}

async function deleteMessage(messageId) {
  if (!confirm('Удалить сообщение?')) return;
  const res = await api(`/chats/${currentChatId}/messages/${messageId}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Не удалось удалить'); return; }
  const el = document.querySelector(`[data-message-id="${messageId}"]`);
  if (el) el.remove();
}

async function deleteChat() {
  if (!currentChatId) return;
  if (!confirm('Удалить чат вместе со всеми сообщениями?')) return;
  const res = await api(`/chats/${currentChatId}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Не удалось удалить чат'); return; }
  currentChatId = null;
  currentChatType = null;
  document.getElementById('chat-area').innerHTML = `
    <div class="empty-state">
      <div class="empty-icon">
        <svg width="28" height="28" fill="none" stroke="var(--muted)" stroke-width="1.5" viewBox="0 0 24 24">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
      </div>
      <p>Выберите чат или создайте новый</p>
    </div>
  `;
  await loadChats();
}

function toggleSearch() {
  const bar = document.getElementById('search-bar');
  const show = bar.style.display === 'none';
  bar.style.display = show ? 'flex' : 'none';
  if (show) document.getElementById('search-input').focus();
  else clearSearch();
}

function openSearch() {
  toggleSearch();
}

async function searchMessages() {
  const q = document.getElementById('search-input').value.trim();
  if (!q) return;
  const res     = await api(`/chats/${currentChatId}/search?q=${encodeURIComponent(q)}`);
  const results = await res.json();
  const el      = document.getElementById('search-results');
  if (!results.length) {
    el.innerHTML = '<div style="padding:10px 16px;font-size:13px;color:var(--muted);background:var(--surface);border-bottom:1px solid var(--border);">Ничего не найдено</div>';
    return;
  }
  el.innerHTML = `<div style="padding:10px 16px;background:var(--surface);border-bottom:1px solid var(--border);max-height:160px;overflow-y:auto;">
    <div style="font-size:11px;color:var(--muted);margin-bottom:8px;font-weight:600;letter-spacing:.04em;">НАЙДЕНО: ${results.length}</div>
    ${results.map(m => `<div style="padding:6px 8px;border-radius:6px;font-size:13px;color:var(--muted);" onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background='none'"><b style="color:var(--text)">${escHtml(m.sender_name)}</b>: ${escHtml(m.text)}</div>`).join('')}
  </div>`;
}

function clearSearch() {
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  const bar = document.getElementById('search-bar');
  if (input) input.value = '';
  if (results) results.innerHTML = '';
  if (bar) bar.style.display = 'none';
}

async function openMembersModal() {
  if (!currentChatId) return;
  document.getElementById('members-modal').classList.add('open');
  await loadMembers();
}

function closeMembersModal(e) {
  const overlay = document.getElementById('members-modal');
  if (!e || e.target === overlay) overlay.classList.remove('open');
}

async function loadMembers() {
  const res     = await api(`/chats/${currentChatId}/members`);
  const members = await res.json();
  const list    = document.getElementById('members-list');
  list.innerHTML = '';
  if (!res.ok) { list.textContent = members.error || 'Ошибка'; return; }

  members.forEach(member => {
    const canDelete = member.role !== 'admin' && Number(member.id) !== Number(me.id);
    const div = document.createElement('div');
    div.style.cssText = 'display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);';
    div.innerHTML = `
      <div
  style="
    width:32px;
    height:32px;
    border-radius:50%;
    background:var(--primary);
    color:#fff;
    display:flex;
    align-items:center;
    justify-content:center;
    font-size:12px;
    font-weight:600;
    flex-shrink:0;
    overflow:hidden;
  "
>
  ${
    member.avatar
      ? `
        <img
          src="${member.avatar}"
          alt="Аватар"
          style="
            width:100%;
            height:100%;
            object-fit:cover;
          "
        >
      `
      : member.username[0].toUpperCase()
  }
</div>
      <div style="flex:1;">
        <div style="font-size:14px;font-weight:600;color:var(--text);">${escHtml(member.username)}</div>
        <div style="font-size:11px;color:var(--muted);">${member.role === 'admin' ? 'администратор' : 'участник'}</div>
      </div>
      ${canDelete ? `<button onclick="deleteMember(${member.id})" style="padding:5px 10px;background:#fdf0ef;border:1px solid #f0cccb;border-radius:6px;font-size:12px;color:var(--danger);cursor:pointer;">Удалить</button>` : ''}
    `;
    list.appendChild(div);
  });

  const memberIds = members.map(m => Number(m.id));
  const select = document.getElementById('new-member-select');
  select.innerHTML = '<option value="">Выберите пользователя...</option>';
  const res2 = await api('/users');
  const users = await res2.json();
  users.filter(u => !memberIds.includes(Number(u.id))).forEach(u => {
    const opt = document.createElement('option');
    opt.value = u.id;
    opt.textContent = u.username;
    select.appendChild(opt);
  });
}

async function addMember() {
  const select = document.getElementById('new-member-select');
  const userId = Number(select.value);
  if (!userId) { alert('Выберите пользователя'); return; }
  const res = await api(`/chats/${currentChatId}/members`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Не удалось добавить'); return; }
  select.value = '';
  await loadMembers();
}

async function deleteMember(userId) {
  if (!confirm('Удалить участника из группы?')) return;
  const res = await api(`/chats/${currentChatId}/members/${userId}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Не удалось удалить'); return; }
  await loadMembers();
}

async function openSaved() {
  const res  = await api('/chats/private', { method: 'POST', body: JSON.stringify({ userId: me.id }) });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Ошибка'); return; }
  await loadChats();
  openChat(data.id, 'Избранное', 'saved');
}

async function openModal(mode) {
  modalMode = mode;
  document.getElementById('modal-title').textContent = mode === 'private' ? 'Новый личный чат' : 'Создать группу';
  document.getElementById('modal-group-name').style.display = mode === 'group' ? '' : 'none';
  document.getElementById('modal-confirm-btn').onclick = mode === 'private' ? createPrivateChat : createGroupChat;

  const res = await api('/users');
  allUsers  = await res.json();

  const list = document.getElementById('user-list');
  if (!allUsers.length) {
    list.innerHTML = '<div style="color:var(--muted);font-size:13px;padding:8px 0;">Нет других пользователей</div>';
  } else {
    list.innerHTML = allUsers.map(u => `
      <div class="user-item">
        <input type="${mode === 'private' ? 'radio' : 'checkbox'}" name="user-sel" value="${u.id}" id="u-${u.id}">
        <label for="u-${u.id}" style="cursor:pointer;">${escHtml(u.username)}</label>
      </div>
    `).join('');
  }
  document.getElementById('modal-overlay').classList.add('open');
}

function closeModal(e) {
  if (!e || e.target === document.getElementById('modal-overlay')) {
    document.getElementById('modal-overlay').classList.remove('open');
  }
}

async function createPrivateChat() {
  const selected = document.querySelector('input[name=user-sel]:checked');
  if (!selected) return alert('Выберите пользователя');
  const res  = await api('/chats/private', { method: 'POST', body: JSON.stringify({ userId: parseInt(selected.value) }) });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Ошибка'); return; }
  closeModal();
  await loadChats();
  const user = allUsers.find(u => u.id === parseInt(selected.value));
  openChat(data.id, user?.username || 'Чат', 'private');
}

async function createGroupChat() {
  const name    = document.getElementById('group-name-input').value.trim();
  const checked = [...document.querySelectorAll('input[name=user-sel]:checked')];
  if (!name) return alert('Введите название группы');
  if (!checked.length) return alert('Выберите хотя бы одного участника');
  const memberIds = checked.map(el => parseInt(el.value));
  const res  = await api('/chats/group', { method: 'POST', body: JSON.stringify({ name, memberIds }) });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Ошибка'); return; }
  closeModal();
  await loadChats();
  openChat(data.id, name, 'group');
}

async function deleteAccount() {
  if (!confirm('Удалить аккаунт? Это нельзя отменить.')) return;
  const res = await api('/users/me', { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Ошибка'); return; }
  localStorage.clear();
  window.location.href = '/';
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/';
}

function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function scrollToBottom() {
  const c = document.getElementById('messages-container');
  if (c) c.scrollTop = c.scrollHeight;
}
async function uploadAvatar(event) {
  const file = event.target.files[0];

  if (!file) {
    return;
  }

  const allowedTypes = [
    "image/png",
    "image/jpeg",
    "image/webp"
  ];

  if (!allowedTypes.includes(file.type)) {
    alert("Можно выбрать только PNG, JPG или WEBP");
    event.target.value = "";
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    alert("Размер изображения должен быть не больше 2 МБ");
    event.target.value = "";
    return;
  }

  const reader = new FileReader();

  reader.onload = async function() {
    const avatar = reader.result;

    try {
      const response = await api("/users/me/avatar", {
        method: "PUT",
        body: JSON.stringify({
          avatar: avatar
        })
      });

      const result = await response.json();

      if (!response.ok) {
        alert(
          result.error ||
          "Не удалось сохранить аватар"
        );
        return;
      }

      me.avatar = result.avatar;

      localStorage.setItem(
        "user",
        JSON.stringify(me)
      );

      showMyAvatar();

      event.target.value = "";

    } catch (error) {
      console.error(
        "Ошибка загрузки аватара:",
        error
      );

      alert("Ошибка соединения с сервером");
    }
  };

  reader.readAsDataURL(file);
}

function closeChatMobile() {
  const sidebar = document.querySelector('.sidebar');
  const chatArea = document.getElementById('chat-area');

  sidebar.classList.remove('mobile-hidden');
  chatArea.classList.remove('mobile-open');
}

/* =====================================================
   ЗАГРУЗКА И ОТПРАВКА ФАЙЛОВ
   ===================================================== */

   async function uploadMessageFile(file) {
    const formData = new FormData();
    formData.append("file", file);
  
    const response = await fetch("/uploads", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: formData
    });
  
    const result = await response.json();
  
    if (!response.ok) {
      throw new Error(
        result.error || "Не удалось загрузить файл"
      );
    }
  
    if (!result.url) {
      throw new Error(
        "Сервер не вернул адрес загруженного файла"
      );
    }
  
    return result;
  }
  
  function detectMessageType(file) {
    if (file.type.startsWith("image/")) {
      return "image";
    }
  
    if (file.type.startsWith("video/")) {
      return "video";
    }
  
    if (file.type.startsWith("audio/")) {
      return "audio";
    }
  
    throw new Error(
      "Можно отправлять только фото, видео и аудио"
    );
  }
  
  async function sendMediaFile(file, forcedType = null, extra = {}) {
    if (!currentChatId) {
      alert("Сначала откройте чат");
      return;
    }
  
    if (!file) {
      return;
    }
  
    try {
      setRecordingStatus("Загрузка файла...");
  
      const uploaded = await uploadMessageFile(file);
  
      const messageType =
        forcedType || detectMessageType(file);
  
      const messageData = {
        chatId: Number(currentChatId),
        type: messageType,
        text: "",
        mediaUrl: uploaded.url,
        thumbnailUrl: extra.thumbnailUrl || null,
        duration: extra.duration || null,
        width: extra.width || null,
        height: extra.height || null,
        fileSize: file.size || null
      };
  
      console.log(
        "Отправка медиа-сообщения:",
        messageData
      );
  
      socket.emit("send_message", messageData, (ack) => {
        console.log("Ответ сервера на send_message:", ack);
        if (ack && ack.ok === false) {
          alert(ack.error || "Сервер отклонил сообщение");
        }
      });
    } catch (error) {
      console.error(
        "Ошибка отправки файла:",
        error
      );
  
      alert(
        error.message || "Не удалось отправить файл"
      );
    } finally {
      hideRecordingStatus();
    }
  }
  async function handleMediaSelected(event) {
    const file = event.target.files?.[0];
  
    event.target.value = "";
  
    if (!file) {
      return;
    }
  
    await sendMediaFile(file);
  }
async function toggleVoiceRecording() {
  if (!currentChatId) {
    return;
  }

  if (
    voiceRecorder &&
    voiceRecorder.state === 'recording'
  ) {
    voiceRecorder.stop();
    return;
  }

  if (
    !navigator.mediaDevices ||
    !window.MediaRecorder
  ) {
    alert(
      'Браузер не поддерживает запись голосовых сообщений'
    );

    return;
  }

  try {
    voiceStream =
      await navigator.mediaDevices.getUserMedia({
        audio: true
      });

    voiceChunks = [];

    const options = getSupportedRecorderOptions([
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4'
    ]);

    voiceRecorder = new MediaRecorder(
      voiceStream,
      options
    );

    voiceRecorder.addEventListener(
      'dataavailable',
      event => {
        if (event.data.size > 0) {
          voiceChunks.push(event.data);
        }
      }
    );

    voiceRecorder.addEventListener(
      'stop',
      sendRecordedVoice
    );

    voiceRecorder.start();

    const button =
      document.getElementById('voice-record-btn');

    if (button) {
      button.textContent = '⏹';
      button.style.background = '#ffdce4';
    }

    setRecordingStatus(
      'Идёт запись голосового сообщения. Нажмите ⏹ для отправки.'
    );
  } catch (error) {
    console.error(error);

    alert(
      'Не удалось получить доступ к микрофону'
    );

    stopMediaTracks(voiceStream);
    voiceStream = null;
  }
}

async function sendRecordedVoice() {
  try {
    setRecordingStatus(
      'Загрузка голосового сообщения...'
    );

    const mimeType =
      voiceRecorder.mimeType || 'audio/webm';

    const extension =
      mimeType.includes('mp4') ? 'm4a' : 'webm';

    const blob = new Blob(
      voiceChunks,
      { type: mimeType }
    );

    const file = new File(
      [blob],
      `voice-${Date.now()}.${extension}`,
      { type: mimeType }
    );

    const uploaded =
      await uploadMessageFile(file);

    socket.emit('send_message', {
      chatId: currentChatId,
      type: 'audio',
      text: '',
      mediaUrl: uploaded.url,
      fileSize: file.size
    }, (ack) => {
      console.log('Ответ сервера на голосовое сообщение:', ack);
      if (ack && ack.ok === false) {
        alert(ack.error || 'Сервер отклонил голосовое сообщение');
      }
    });
  } catch (error) {
    console.error(error);
    alert(error.message);
  } finally {
    stopMediaTracks(voiceStream);

    voiceStream = null;
    voiceRecorder = null;
    voiceChunks = [];

    const button =
      document.getElementById('voice-record-btn');

    if (button) {
      button.textContent = '🎤';
      button.style.background = 'var(--bg)';
    }

    hideRecordingStatus();
  }
}
async function toggleVideoNoteRecording() {
  if (!currentChatId) {
    return;
  }

  if (
    videoNoteRecorder &&
    videoNoteRecorder.state === 'recording'
  ) {
    videoNoteRecorder.stop();
    return;
  }

  if (
    !navigator.mediaDevices ||
    !window.MediaRecorder
  ) {
    alert(
      'Браузер не поддерживает запись видеосообщений'
    );

    return;
  }

  try {
    videoNoteStream =
      await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: {
            ideal: 480
          },
          height: {
            ideal: 480
          }
        },
        audio: true
      });

    videoNoteChunks = [];

    const options = getSupportedRecorderOptions([
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4'
    ]);

    videoNoteRecorder = new MediaRecorder(
      videoNoteStream,
      options
    );

    showVideoNotePreview(videoNoteStream);

    videoNoteRecorder.addEventListener(
      'dataavailable',
      event => {
        if (event.data.size > 0) {
          videoNoteChunks.push(event.data);
        }
      }
    );

    videoNoteRecorder.addEventListener(
      'stop',
      sendRecordedVideoNote
    );

    videoNoteRecorder.start();

    const button =
      document.getElementById('video-note-btn');

    if (button) {
      button.textContent = '⏹';
      button.style.background = '#ffdce4';
    }

    setRecordingStatus(
      'Идёт запись видеокружка. Нажмите ⏹ для отправки.'
    );
  } catch (error) {
    console.error(error);

    alert(
      'Не удалось получить доступ к камере и микрофону'
    );

    stopMediaTracks(videoNoteStream);
    videoNoteStream = null;
  }
}

async function sendRecordedVideoNote() {
  try {
    setRecordingStatus(
      'Загрузка видеосообщения...'
    );

    const mimeType =
      videoNoteRecorder.mimeType || 'video/webm';

    const extension =
      mimeType.includes('mp4') ? 'mp4' : 'webm';

    const blob = new Blob(
      videoNoteChunks,
      { type: mimeType }
    );

    const file = new File(
      [blob],
      `video-note-${Date.now()}.${extension}`,
      { type: mimeType }
    );

    const uploaded =
      await uploadMessageFile(file);

    socket.emit('send_message', {
      chatId: currentChatId,
      type: 'video_note',
      text: '',
      mediaUrl: uploaded.url,
      fileSize: file.size,
      width: 480,
      height: 480
    }, (ack) => {
      console.log('Ответ сервера на видеокружок:', ack);
      if (ack && ack.ok === false) {
        alert(ack.error || 'Сервер отклонил видеокружок');
      }
    });
  } catch (error) {
    console.error(error);
    alert(error.message);
  } finally {
    stopMediaTracks(videoNoteStream);

    videoNoteStream = null;
    videoNoteRecorder = null;
    videoNoteChunks = [];

    removeVideoNotePreview();

    const button =
      document.getElementById('video-note-btn');

    if (button) {
      button.textContent = '⭕';
      button.style.background = 'var(--bg)';
    }

    hideRecordingStatus();
  }
}
function getSupportedRecorderOptions(types) {
  for (const mimeType of types) {
    if (MediaRecorder.isTypeSupported(mimeType)) {
      return {
        mimeType
      };
    }
  }

  return {};
}

function stopMediaTracks(stream) {
  if (!stream) {
    return;
  }

  stream.getTracks().forEach(track => {
    track.stop();
  });
}

function setRecordingStatus(text) {
  const element =
    document.getElementById('recording-status');

  if (!element) {
    return;
  }

  element.textContent = text;
  element.style.display = 'block';
}

function hideRecordingStatus() {
  const element =
    document.getElementById('recording-status');

  if (!element) {
    return;
  }

  element.textContent = '';
  element.style.display = 'none';
}

function showVideoNotePreview(stream) {
  removeVideoNotePreview();

  const preview = document.createElement('div');

  preview.id = 'video-note-preview';

  preview.style.cssText = `
    position:fixed;
    inset:0;
    background:rgba(0,0,0,.7);
    z-index:9999;
    display:flex;
    flex-direction:column;
    align-items:center;
    justify-content:center;
    gap:18px;
  `;

  preview.innerHTML = `
    <video
      id="video-note-preview-video"
      autoplay
      muted
      playsinline
      style="
        width:280px;
        height:280px;
        max-width:80vw;
        max-height:80vw;
        border-radius:50%;
        object-fit:cover;
        background:#000;
        border:5px solid #fff;
      "
    ></video>

    <button
      onclick="toggleVideoNoteRecording()"
      style="
        border:none;
        border-radius:24px;
        padding:12px 22px;
        background:#e6465d;
        color:white;
        font-size:14px;
        font-weight:700;
        cursor:pointer;
      "
    >
      Остановить и отправить
    </button>
  `;

  document.body.appendChild(preview);

  const video =
    document.getElementById(
      'video-note-preview-video'
    );

  video.srcObject = stream;
}

function removeVideoNotePreview() {
  const preview =
    document.getElementById(
      'video-note-preview'
    );

  if (preview) {
    preview.remove();
  }
}
loadChats();
