const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chat.controller');
const { protect } = require('../middleware/auth.middleware');

router.use(protect);

router.get('/room/:roomId', chatController.getRoomMessages);
router.get('/my-chats', chatController.getMyChats);

module.exports = router;
