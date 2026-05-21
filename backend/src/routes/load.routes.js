const express = require('express');
const router = express.Router();
const loadController = require('../controllers/load.controller');
const { protect } = require('../middleware/auth.middleware');
const { isBrokerOrDealer, isCarrier } = require('../middleware/rbac.middleware');

router.use(protect);

router.post('/', isBrokerOrDealer, loadController.createLoad);
router.get('/', loadController.getLoads);
router.get('/favorites', loadController.getFavorites);
router.get('/:id', loadController.getLoadById);
router.put('/:id', loadController.updateLoad);
router.put('/:id/status', loadController.updateLoadStatus);
router.post('/:id/favorite', loadController.favoriteLoad);

module.exports = router;
