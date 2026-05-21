const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const { protect } = require('../middleware/auth.middleware');
const { isAdmin } = require('../middleware/rbac.middleware');

router.use(protect);
router.use(isAdmin);

router.get('/kpis', adminController.getDashboardKPIs);
router.put('/user/:id/approve', adminController.approveUser);
router.put('/user/:id/suspend', adminController.suspendUser);
router.post('/broadcast', adminController.broadcastAnnouncement);

module.exports = router;
