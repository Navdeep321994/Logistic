const express = require('express');
const router = express.Router();
const dispatchController = require('../controllers/dispatch.controller');
const { protect } = require('../middleware/auth.middleware');
const { isDispatcher, isDriver } = require('../middleware/rbac.middleware');

router.use(protect);

router.get('/drivers', dispatchController.getDrivers);
router.post('/assign', isDispatcher, dispatchController.assignLoad);
router.post('/auto-assign', isDispatcher, dispatchController.autoAssign);
router.post('/exception', dispatchController.reportException);
router.post('/hos', isDriver, dispatchController.reportHOS);

module.exports = router;
