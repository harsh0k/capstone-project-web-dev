const express = require('express');
const router = express.Router();
const sessionController = require('../controllers/sessionController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');

router.get('/live-board', sessionController.getLiveQueueStatus);
router.post('/', verifyToken, authorizeRoles('member'), sessionController.bookSession);
router.get('/my-history', verifyToken, authorizeRoles('member'), sessionController.getMySessions);
router.get('/trainer-queue', verifyToken, authorizeRoles('trainer'), sessionController.getTrainerQueue);
router.get('/all', verifyToken, authorizeRoles('admin'), sessionController.getAllSessionsAdmin);
router.get('/admin/analytics', verifyToken, authorizeRoles('admin'), sessionController.getAdminAnalytics);
router.get('/:id/workout-pdf', verifyToken, authorizeRoles('admin', 'trainer', 'member'), sessionController.downloadWorkoutPDF);
router.patch('/:id/status', verifyToken, authorizeRoles('admin', 'trainer'), sessionController.updateTokenStatus);
router.get('/:id/messages', verifyToken, authorizeRoles('admin', 'trainer', 'member'), sessionController.getSessionMessages);
router.post('/:id/messages', verifyToken, authorizeRoles('admin', 'trainer', 'member'), sessionController.sendSessionMessage);

module.exports = router;
