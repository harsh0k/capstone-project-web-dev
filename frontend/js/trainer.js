const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user') || 'null');
if (!token || !user || user.role !== 'trainer') window.location.href = 'index.html';

document.getElementById('userBadge').innerText = `${user.name}`;
let trainerProfile = null;
let fullQueue = [];

function showToast(msg, type = 'success') {
    const box = document.getElementById('toastBox');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerText = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4000);
}

const socket = io();
socket.on('queueUpdate', () => loadQueue());

async function loadQueue() {
    const res = await fetch('/api/sessions/trainer-queue', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    if (!data.success) return;

    trainerProfile = data.trainer;
    fullQueue = data.data || [];

    if (typeof joinAllSessionRooms === 'function') {
        joinAllSessionRooms(fullQueue.map(s => s.id));
    }

    const availBtn = document.getElementById('availBtn');
    availBtn.innerText = trainerProfile.is_available ? 'Status: On Floor' : 'Status: Off Floor';
    availBtn.style.background = trainerProfile.is_available ? '#16a34a' : '#64748b';

    renderQueue(fullQueue);
}

function renderQueue(list) {
    document.getElementById('trainerQueue').innerHTML = list.map(s => `
        <tr>
            <td><strong>#${s.token_number}</strong></td>
            <td>${s.member_name}<div style="font-size:0.78rem; color:#64748b;">${s.member_phone || ''}</div></td>
            <td>${s.fitness_goal}</td>
            <td><span class="badge badge-${s.status === 'In-Progress' ? 'progress' : s.status === 'Completed' ? 'completed' : 'waiting'}">${s.status}</span></td>
            <td><input type="text" id="plan-${s.id}" value="${s.workout_plan || ''}" placeholder="4x12 Bench Press, 3x15 Cable Fly..." style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; width:100%;"></td>
            <td style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn btn-sm btn-warning" onclick="updateStatus(${s.id}, 'In-Progress')">Call Next</button>
                <button class="btn btn-sm btn-success" onclick="updateStatus(${s.id}, 'Completed')">Complete Session</button>
                <button class="btn btn-sm" data-chat-btn="${s.id}" onclick="openChat(${s.id}, 'Token #${s.token_number} (${s.member_name})')">Chat</button>
            </td>
        </tr>
    `).join('');

    if (typeof updateUnreadBadges === 'function') updateUnreadBadges();
}

document.getElementById('memberSearch').addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    renderQueue(fullQueue.filter(m => m.member_name.toLowerCase().includes(q) || String(m.token_number).includes(q)));
});

async function updateStatus(id, status) {
    const plan = document.getElementById(`plan-${id}`).value;
    const res = await fetch(`/api/sessions/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status, workoutPlan: plan })
    });
    const data = await res.json();
    if (!data.success) return showToast(data.message, 'error');
    showToast(data.message, 'success');
    loadQueue();
}

async function toggleMyAvailability() {
    if (!trainerProfile) return;
    const nextState = !trainerProfile.is_available;
    await fetch(`/api/trainers/${trainerProfile.id}/availability`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ isAvailable: nextState })
    });
    showToast(`Availability set to ${nextState ? 'On Floor' : 'Off Floor'}`);
    loadQueue();
}

function logout() { localStorage.clear(); window.location.href = 'index.html'; }
loadQueue();
