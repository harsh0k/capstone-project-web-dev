const bcrypt = require('bcryptjs');
const db = require('../config/db');

exports.addTrainer = async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const { name, email, phone, password, specialty, sessionFee, zoneName } = req.body;

        const hashed = await bcrypt.hash(password || 'Trainer@123', 10);
        const [userRes] = await conn.query(
            'INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, ?)',
            [name, email, phone || '', hashed, 'trainer']
        );

        const [trainerRes] = await conn.query(
            'INSERT INTO trainers (user_id, specialty, session_fee, zone_name) VALUES (?, ?, ?, ?)',
            [userRes.insertId, specialty, sessionFee || 400, zoneName || 'Zone A - Strength']
        );

        await conn.commit();
        res.status(201).json({
            success: true,
            message: 'Trainer onboarded successfully',
            data: { trainerId: trainerRes.insertId, name, specialty, zoneName: zoneName || 'Zone A - Strength' }
        });
    } catch (error) {
        await conn.rollback();
        res.status(400).json({ success: false, message: error.message });
    } finally {
        conn.release();
    }
};

exports.getAllTrainers = async (req, res) => {
    try {
        const [trainers] = await db.query(`
            SELECT t.id AS trainerId, u.name, u.email, u.phone, t.specialty, t.session_fee, t.zone_name, t.is_available
            FROM trainers t
            JOIN users u ON t.user_id = u.id
        `);
        res.json({ success: true, data: trainers });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.toggleAvailability = async (req, res) => {
    try {
        const { isAvailable } = req.body;
        await db.query('UPDATE trainers SET is_available = ? WHERE id = ?', [isAvailable ? 1 : 0, req.params.id]);
        res.json({ success: true, message: 'Trainer availability updated' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
