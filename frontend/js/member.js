const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user') || 'null');
if (!token || !user || user.role !== 'member') window.location.href = 'index.html';

document.getElementById('userBadge').innerText = `${user.name}`;
document.getElementById('sessionDate').value = new Date().toISOString().split('T')[0];

let myActiveTokens = [];

function showToast(msg, type = 'success') {
    const box = document.getElementById('toastBox');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerText = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4000);
}

function playDing() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
    } catch (e) {}
}

const socket = io();
socket.on('queueUpdate', (payload) => {
    loadLiveBoard();
    loadMyHistory();
    if (payload.nowTrainingToken > 0) {
        playDing();
        const banner = document.getElementById('callBanner');
        document.getElementById('callBannerText').innerText =
            `NOW TRAINING: Token #${payload.nowTrainingToken} (${payload.trainerName} • ${payload.zoneName})`;
        banner.style.display = 'flex';
    }
});

async function loadLiveBoard() {
    const res = await fetch('/api/sessions/live-board');
    const data = await res.json();
    document.getElementById('liveBoard').innerHTML = (data.data || []).map(t => `
        <div class="token-card ${t.is_available ? '' : 'offline'}">
            <h4>${t.trainerName}</h4>
            <div class="token-spec">${t.specialty} • ${t.zone_name}</div>
            <div class="token-number">Token #${t.nowTrainingToken || '--'}</div>
            <div class="token-meta">
                ${t.is_available ? `Now Training • ${t.waitingCount} Waiting` : 'Trainer Currently Off-Floor'}
            </div>
        </div>
    `).join('');
}

async function loadTrainers() {
    const res = await fetch('/api/trainers', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    document.getElementById('trainerSelect').innerHTML = (data.data || []).map(t =>
        `<option value="${t.trainerId}" ${!t.is_available ? 'disabled' : ''}>
            ${t.name} (${t.specialty}) — ₹${t.session_fee} ${!t.is_available ? '[Off-Floor]' : ''}
        </option>`
    ).join('');
}

async function loadMyHistory() {
    const res = await fetch('/api/sessions/my-history', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    myActiveTokens = data.data || [];

    if (typeof joinAllSessionRooms === 'function') {
        joinAllSessionRooms(myActiveTokens.map(s => s.id));
    }

    document.getElementById('myHistory').innerHTML = myActiveTokens.map(s => {
        let waitInfo = `<span class="badge badge-${s.status === 'In-Progress' ? 'progress' : s.status === 'Completed' ? 'completed' : 'waiting'}">${s.status}</span>`;
        if (s.status === 'Waiting') {
            const estMins = (s.members_ahead + 1) * 15;
            waitInfo += `<div style="font-size:0.78rem; color:#64748b; margin-top:4px;">${s.members_ahead} ahead • ~${estMins} min wait</div>`;
        }
        return `
            <tr>
                <td><strong>#${s.token_number}</strong></td>
                <td>${s.trainer_name}<div style="font-size:0.78rem; color:#64748b;">${s.zone_name} • ${new Date(s.session_date).toLocaleDateString('en-IN')}</div></td>
                <td>${waitInfo}</td>
                <td>${s.workout_plan || '<span style="color:#94a3b8;">Awaiting session</span>'}</td>
                <td style="display:flex; gap:6px;">
                    <button class="btn btn-sm btn-outline" onclick="downloadWorkout(${s.id}, ${s.token_number})">PDF Plan</button>
                    <button class="btn btn-sm" data-chat-btn="${s.id}" onclick="openChat(${s.id}, 'Chat — Token #${s.token_number}')">Chat</button>
                </td>
            </tr>
        `;
    }).join('');

    if (typeof updateUnreadBadges === 'function') updateUnreadBadges();
}

async function downloadWorkout(id, tokenNo) {
    const res = await fetch(`/api/sessions/${id}/workout-pdf`, { headers: { Authorization: `Bearer ${token}` } });
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WorkoutPlan_Token_${tokenNo}.pdf`;
    a.click();
}

document.getElementById('bookForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        trainerId: Number(document.getElementById('trainerSelect').value),
        sessionDate: document.getElementById('sessionDate').value,
        fitnessGoal: document.getElementById('fitnessGoal').value
    };
    const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) return showToast(data.message, 'error');
    showToast(data.message, 'success');
    e.target.reset();
    document.getElementById('sessionDate').value = new Date().toISOString().split('T')[0];
    loadMyHistory();
    loadLiveBoard();
});

function logout() { localStorage.clear(); window.location.href = 'index.html'; }

loadLiveBoard();
loadTrainers();
loadMyHistory();
