const express = require('express');
const router = express.Router();
const trainerController = require('../controllers/trainerController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');

router.get('/', verifyToken, trainerController.getAllTrainers);
router.post('/', verifyToken, authorizeRoles('admin'), trainerController.addTrainer);
router.patch('/:id/availability', verifyToken, authorizeRoles('admin', 'trainer'), trainerController.toggleAvailability);

module.exports = router;
