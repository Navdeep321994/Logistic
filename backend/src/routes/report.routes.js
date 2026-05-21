const express = require('express');
const router = express.Router();
const reportController = require('../controllers/report.controller');
const { protect } = require('../middleware/auth.middleware');
const { isAdmin } = require('../middleware/rbac.middleware');

router.use(protect);
router.use(isAdmin);

router.get('/dispatch', reportController.getDispatchReport);
router.get('/financial', reportController.getFinancialReport);

module.exports = router;
