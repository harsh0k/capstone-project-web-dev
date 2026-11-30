const PDFDocument = require('pdfkit');
const db = require('../config/db');

async function broadcastLiveQueue(io, trainerId, date) {
    const [[current]] = await db.query(
        `SELECT s.token_number, u.name AS member_name, t.zone_name, tu.name AS trainer_name
         FROM sessions s
         JOIN users u ON s.member_id = u.id
         JOIN trainers t ON s.trainer_id = t.id
         JOIN users tu ON t.user_id = tu.id
         WHERE s.trainer_id = ? AND s.session_date = ? AND s.status = 'In-Progress'
         ORDER BY s.token_number ASC LIMIT 1`,
        [trainerId, date]
    );

    const [[waiting]] = await db.query(
        `SELECT COUNT(*) AS waitingCount FROM sessions
         WHERE trainer_id = ? AND session_date = ? AND status = 'Waiting'`,
        [trainerId, date]
    );

    io.emit('queueUpdate', {
        trainerId: Number(trainerId),
        date,
        nowTrainingToken: current ? current.token_number : 0,
        nowTrainingMember: current ? current.member_name : null,
        trainerName: current ? current.trainer_name : null,
        zoneName: current ? current.zone_name : null,
        waitingCount: waiting.waitingCount
    });
}

exports.bookSession = async (req, res) => {
    try {
        const { trainerId, sessionDate, fitnessGoal } = req.body;
        const today = sessionDate || new Date().toISOString().split('T')[0];

        const [trainerRows] = await db.query('SELECT is_available FROM trainers WHERE id = ?', [trainerId]);
        if (trainerRows.length === 0) return res.status(404).json({ success: false, message: 'Trainer not found.' });
        if (!trainerRows[0].is_available) {
            return res.status(400).json({ success: false, message: 'Selected trainer is currently off-floor.' });
        }

        const [[lastToken]] = await db.query(
            'SELECT COALESCE(MAX(token_number), 0) AS maxToken FROM sessions WHERE trainer_id = ? AND session_date = ?',
            [trainerId, today]
        );

        const nextToken = lastToken.maxToken + 1;

        const [result] = await db.query(
            `INSERT INTO sessions (member_id, trainer_id, session_date, token_number, fitness_goal, status)
             VALUES (?, ?, ?, ?, ?, 'Waiting')`,
            [req.user.id, trainerId, today, nextToken, fitnessGoal || 'General Strength & Conditioning']
        );

        const io = req.app.get('io');
        await broadcastLiveQueue(io, trainerId, today);

        res.status(201).json({
            success: true,
            message: `Session Token #${nextToken} booked successfully!`,
            data: {
                sessionId: result.insertId,
                tokenNumber: nextToken,
                sessionDate: today,
                status: 'Waiting'
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getMySessions = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT s.*, u.name AS trainer_name, t.specialty, t.zone_name, t.session_fee,
                (SELECT COUNT(*) FROM sessions s2 
                 WHERE s2.trainer_id = s.trainer_id 
                   AND s2.session_date = s.session_date 
                   AND s2.status = 'Waiting' 
                   AND s2.token_number < s.token_number) AS members_ahead
            FROM sessions s
            JOIN trainers t ON s.trainer_id = t.id
            JOIN users u ON t.user_id = u.id
            WHERE s.member_id = ?
            ORDER BY s.session_date DESC, s.token_number DESC
        `, [req.user.id]);
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getTrainerQueue = async (req, res) => {
    try {
        const today = req.query.date || new Date().toISOString().split('T')[0];
        const [trainers] = await db.query('SELECT id, is_available, zone_name FROM trainers WHERE user_id = ?', [req.user.id]);
        if (trainers.length === 0) return res.status(404).json({ success: false, message: 'Trainer profile not found' });

        const trainer = trainers[0];
        const [queue] = await db.query(`
            SELECT s.*, u.name AS member_name, u.phone AS member_phone
            FROM sessions s
            JOIN users u ON s.member_id = u.id
            WHERE s.trainer_id = ? AND s.session_date = ?
            ORDER BY s.token_number ASC
        `, [trainer.id, today]);

        res.json({ success: true, trainer, data: queue });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getAllSessionsAdmin = async (req, res) => {
    try {
        const today = req.query.date || new Date().toISOString().split('T')[0];
        const [rows] = await db.query(`
            SELECT s.*, m.name AS member_name, m.phone AS member_phone, tu.name AS trainer_name, t.zone_name, t.session_fee
            FROM sessions s
            JOIN users m ON s.member_id = m.id
            JOIN trainers t ON s.trainer_id = t.id
            JOIN users tu ON t.user_id = tu.id
            WHERE s.session_date = ?
            ORDER BY s.trainer_id ASC, s.token_number ASC
        `, [today]);
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getAdminAnalytics = async (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];
        const [[stats]] = await db.query(`
            SELECT 
                COUNT(*) AS totalToday,
                SUM(CASE WHEN s.status = 'Waiting' THEN 1 ELSE 0 END) AS waitingCount,
                SUM(CASE WHEN s.status = 'Completed' THEN 1 ELSE 0 END) AS completedCount,
                COALESCE(SUM(CASE WHEN s.status != 'Cancelled' THEN t.session_fee ELSE 0 END), 0) AS estRevenue
            FROM sessions s
            JOIN trainers t ON s.trainer_id = t.id
            WHERE s.session_date = ?
        `, [today]);

        res.json({ success: true, data: stats });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.updateTokenStatus = async (req, res) => {
    try {
        const { status, workoutPlan } = req.body;
        const { id } = req.params;

        const [sessions] = await db.query('SELECT * FROM sessions WHERE id = ?', [id]);
        if (sessions.length === 0) return res.status(404).json({ success: false, message: 'Session not found' });
        const session = sessions[0];

        if (status === 'In-Progress') {
            await db.query(
                `UPDATE sessions SET status = 'Completed' 
                 WHERE trainer_id = ? AND session_date = ? AND status = 'In-Progress'`,
                [session.trainer_id, session.session_date]
            );
        }

        await db.query(
            'UPDATE sessions SET status = ?, workout_plan = COALESCE(?, workout_plan) WHERE id = ?',
            [status, workoutPlan || null, id]
        );

        const dateStr = new Date(session.session_date).toISOString().split('T')[0];
        const io = req.app.get('io');
        await broadcastLiveQueue(io, session.trainer_id, dateStr);

        res.json({ success: true, message: `Session Token #${session.token_number} updated to ${status}` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getLiveQueueStatus = async (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];
        const [summary] = await db.query(`
            SELECT t.id AS trainerId, u.name AS trainerName, t.specialty, t.zone_name, t.is_available,
                COALESCE((SELECT token_number FROM sessions WHERE trainer_id = t.id AND session_date = ? AND status = 'In-Progress' LIMIT 1), 0) AS nowTrainingToken,
                (SELECT COUNT(*) FROM sessions WHERE trainer_id = t.id AND session_date = ? AND status = 'Waiting') AS waitingCount
            FROM trainers t
            JOIN users u ON t.user_id = u.id
        `, [today, today]);

        res.json({ success: true, data: summary });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.downloadWorkoutPDF = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT s.*, m.name AS member_name, m.phone AS member_phone,
                   tu.name AS trainer_name, t.specialty, t.zone_name
            FROM sessions s
            JOIN users m ON s.member_id = m.id
            JOIN trainers t ON s.trainer_id = t.id
            JOIN users tu ON t.user_id = tu.id
            WHERE s.id = ?
        `, [req.params.id]);

        if (rows.length === 0) return res.status(404).json({ success: false, message: 'Record not found' });
        const record = rows[0];

        const doc = new PDFDocument({ margin: 50 });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=WorkoutPlan_Token_${record.token_number}.pdf`);
        doc.pipe(res);

        doc.fillColor('#ea580c').fontSize(22).text('FITQUEUE PERFORMANCE GYM', { align: 'center' });
        doc.fillColor('#475569').fontSize(10).text('Sector 29, Gurugram • Contact: +91-9876543210 • Reg No: HR-GYM-2026', { align: 'center' });
        doc.moveDown();
        doc.moveTo(50, doc.y).lineTo(550, doc.y).strokeColor('#cbd5e1').stroke();
        doc.moveDown();

        doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text(`Assigned Coach: ${record.trainer_name} (${record.specialty})`);
        doc.font('Helvetica').fontSize(10).text(`Training Zone: ${record.zone_name} | Date: ${new Date(record.session_date).toLocaleDateString('en-IN')}`);
        doc.moveDown(0.8);

        doc.font('Helvetica-Bold').fontSize(11).text(`Member Name: ${record.member_name}   |   Slot Token #: ${record.token_number}`);
        doc.font('Helvetica').fontSize(10).text(`Phone: ${record.member_phone || 'N/A'}   |   Status: ${record.status}`);
        doc.moveDown();
        doc.moveTo(50, doc.y).lineTo(550, doc.y).strokeColor('#cbd5e1').stroke();
        doc.moveDown();

        doc.font('Helvetica-Bold').fontSize(11).text('Fitness Goal & Focus Area:');
        doc.font('Helvetica').fontSize(10).text(record.fitness_goal || 'General Fitness & Conditioning');
        doc.moveDown();

        doc.fillColor('#ea580c').font('Helvetica-Bold').fontSize(14).text('Customized Workout & Diet Routine:');
        doc.moveDown(0.4);
        doc.fillColor('#0f172a').font('Helvetica').fontSize(11).text(
            record.workout_plan || 'Session pending. Workout routine will be updated by your trainer.',
            { lineGap: 5 }
        );

        doc.moveDown(4);
        doc.fontSize(9).fillColor('#64748b').text('Digitally generated via FitQueue Gym Portal • Train Hard, Stay Consistent.', { align: 'center' });
        doc.end();
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getSessionMessages = async (req, res) => {
    try {
        const [rows] = await db.query(
            'SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC',
            [req.params.id]
        );
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.sendSessionMessage = async (req, res) => {
    try {
        const { messageText } = req.body;
        const sessionId = req.params.id;
        if (!messageText || !messageText.trim()) {
            return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
        }

        const [result] = await db.query(
            `INSERT INTO messages (session_id, sender_id, sender_name, sender_role, message_text)
             VALUES (?, ?, ?, ?, ?)`,
            [sessionId, req.user.id, req.user.name, req.user.role, messageText.trim()]
        );

        const newMessage = {
            id: result.insertId,
            session_id: Number(sessionId),
            sender_id: req.user.id,
            sender_name: req.user.name,
            sender_role: req.user.role,
            message_text: messageText.trim(),
            created_at: new Date()
        };

        const io = req.app.get('io');
        io.to(`session-${sessionId}`).emit('newChatMessage', newMessage);

        res.status(201).json({ success: true, data: newMessage });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
