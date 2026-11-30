const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user') || 'null');
if (!token || !user || user.role !== 'admin') window.location.href = 'index.html';

document.getElementById('userBadge').innerText = `${user.name}`;

function showToast(msg, type = 'success') {
    const box = document.getElementById('toastBox');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerText = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4000);
}

const socket = io();
socket.on('queueUpdate', () => {
    loadAdminQueue();
    loadStats();
});

async function loadStats() {
    const res = await fetch('/api/sessions/admin/analytics', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    if (data.success) {
        document.getElementById('statTotal').innerText = data.data.totalToday || 0;
        document.getElementById('statWaiting').innerText = data.data.waitingCount || 0;
        document.getElementById('statCompleted').innerText = data.data.completedCount || 0;
        document.getElementById('statRevenue').innerText = `₹${Number(data.data.estRevenue || 0).toFixed(0)}`;
    }
}

document.getElementById('addTrainerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        name: document.getElementById('trainerName').value,
        email: document.getElementById('trainerEmail').value,
        password: document.getElementById('trainerPass').value,
        specialty: document.getElementById('trainerSpec').value,
        zoneName: document.getElementById('trainerZone').value,
        sessionFee: Number(document.getElementById('trainerFee').value)
    };
    const res = await fetch('/api/trainers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) return showToast(data.message, 'error');
    showToast('Trainer onboarded successfully!', 'success');
    e.target.reset();
});

async function loadAdminQueue() {
    const res = await fetch('/api/sessions/all', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    const list = data.data || [];

    if (typeof joinAllSessionRooms === 'function') {
        joinAllSessionRooms(list.map(s => s.id));
    }

    document.getElementById('adminQueue').innerHTML = list.map(s => `
        <tr>
            <td><strong>#${s.token_number}</strong></td>
            <td>${s.member_name}</td>
            <td>${s.trainer_name} (${s.zone_name})</td>
            <td><span class="badge badge-${s.status === 'In-Progress' ? 'progress' : s.status === 'Completed' ? 'completed' : s.status === 'Cancelled' ? 'cancelled' : 'waiting'}">${s.status}</span></td>
            <td style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn btn-sm btn-warning" onclick="overrideStatus(${s.id}, 'In-Progress')">Call</button>
                <button class="btn btn-sm btn-danger" onclick="overrideStatus(${s.id}, 'Cancelled')">Cancel</button>
                <button class="btn btn-sm" data-chat-btn="${s.id}" onclick="openChat(${s.id}, 'Front Desk — Token #${s.token_number}')">Chat</button>
            </td>
        </tr>
    `).join('');

    if (typeof updateUnreadBadges === 'function') updateUnreadBadges();
}

async function overrideStatus(id, status) {
    await fetch(`/api/sessions/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status })
    });
    showToast(`Session Token updated to ${status}`);
    loadAdminQueue();
    loadStats();
}

function logout() { localStorage.clear(); window.location.href = 'index.html'; }
loadStats();
loadAdminQueue();
