const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/payment.controller');
const { protect } = require('../middleware/auth.middleware');
const { isBrokerOrDealer, isCarrier } = require('../middleware/rbac.middleware');

router.use(protect);

router.post('/invoice', isBrokerOrDealer, paymentController.createInvoice);
router.get('/', paymentController.getPayments);
router.post('/:id/pay', paymentController.payInvoice);
router.get('/earnings', isCarrier, paymentController.getEarnings);

module.exports = router;
