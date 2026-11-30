let activeChatSessionId = null;
const unreadCounts = {};
const originalPageTitle = document.title;

document.body.insertAdjacentHTML('beforeend', `
    <div class="chat-modal" id="chatModal">
        <div class="chat-header">
            <span id="chatTitle">Coaching Chat</span>
            <button onclick="closeChat()" style="background:none;border:none;color:#fff;font-size:1.1rem;cursor:pointer;">✕</button>
        </div>
        <div class="chat-messages" id="chatMessages"></div>
        <form class="chat-input-box" id="chatForm">
            <input type="text" id="chatInput" placeholder="Type message..." required autocomplete="off">
            <button type="submit" class="btn btn-sm">Send</button>
        </form>
    </div>
`);

function playMsgTone() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.16);
    } catch (e) {}
}

function joinAllSessionRooms(sessionIds) {
    (sessionIds || []).forEach(id => {
        socket.emit('joinSessionRoom', id);
    });
}

function updateUnreadBadges() {
    document.querySelectorAll('[data-chat-btn]').forEach(btn => {
        const sessionId = Number(btn.getAttribute('data-chat-btn'));
        const count = unreadCounts[sessionId] || 0;
        if (count > 0) {
            btn.innerHTML = `Chat <span style="background:#dc2626;color:#fff;padding:1px 6px;border-radius:10px;font-size:0.72rem;margin-left:4px;">${count}</span>`;
        } else {
            btn.innerHTML = 'Chat';
        }
    });

    const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);
    document.title = totalUnread > 0 ? `(${totalUnread}) New Message - ${originalPageTitle}` : originalPageTitle;
}

socket.on('newChatMessage', (msg) => {
    const sessionId = Number(msg.session_id);
    const isMine = Number(msg.sender_id) === Number(user.id);

    if (Number(activeChatSessionId) === sessionId) {
        appendMessage(msg);
    } else if (!isMine) {
        unreadCounts[sessionId] = (unreadCounts[sessionId] || 0) + 1;
        updateUnreadBadges();
        playMsgTone();
        if (typeof showToast === 'function') {
            showToast(`💬 ${msg.sender_name} (${msg.sender_role.toUpperCase()}): ${msg.message_text}`, 'success');
        }
    }
});

function appendMessage(msg) {
    const box = document.getElementById('chatMessages');
    const isMine = Number(msg.sender_id) === Number(user.id);
    const div = document.createElement('div');
    div.className = `msg-bubble ${isMine ? 'msg-mine' : 'msg-other'}`;
    div.innerHTML = `
        <div class="msg-meta">${isMine ? 'You' : `${msg.sender_name} (${msg.sender_role.toUpperCase()})`}</div>
        <div>${msg.message_text}</div>
    `;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
}

async function openChat(sessionId, label) {
    activeChatSessionId = Number(sessionId);
    unreadCounts[activeChatSessionId] = 0;
    updateUnreadBadges();

    document.getElementById('chatTitle').innerText = label;
    document.getElementById('chatModal').style.display = 'flex';
    document.getElementById('chatMessages').innerHTML = '';

    socket.emit('joinSessionRoom', sessionId);

    const res = await fetch(`/api/sessions/${sessionId}/messages`, {
        headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    (data.data || []).forEach(appendMessage);
}

function closeChat() {
    document.getElementById('chatModal').style.display = 'none';
    activeChatSessionId = null;
}

document.getElementById('chatForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeChatSessionId) return;
    const input = document.getElementById('chatInput');
    const text = input.value.trim();
    if (!text) return;

    input.value = '';
    await fetch(`/api/sessions/${activeChatSessionId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messageText: text })
    });
});
