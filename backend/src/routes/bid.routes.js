const express = require('express');
const router = express.Router();
const bidController = require('../controllers/bid.controller');
const { protect } = require('../middleware/auth.middleware');
const { isCarrier, isBrokerOrDealer } = require('../middleware/rbac.middleware');

router.use(protect);

router.post('/load/:loadId', isCarrier, bidController.placeBid);
router.post('/load/:loadId/accept', isBrokerOrDealer, bidController.acceptBid);
router.post('/load/:loadId/reject', isBrokerOrDealer, bidController.rejectBid);
router.post('/load/:loadId/counter', isBrokerOrDealer, bidController.counterBid);
router.post('/load/:loadId/quickbook', isCarrier, bidController.quickBook);

module.exports = router;
