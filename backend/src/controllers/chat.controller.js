const ChatMessage = require('../models/ChatMessage.model');

// Get message history for a specific room
exports.getRoomMessages = async (req, res) => {
  try {
    const { roomId } = req.params;
    const messages = await ChatMessage.find({ roomId })
      .populate('senderId', 'firstName lastName profile avatar role')
      .sort({ createdAt: 1 });

    res.json({ success: true, count: messages.length, data: messages });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get all active chat sessions/rooms for the current user
exports.getMyChats = async (req, res) => {
  try {
    const userId = req.user._id;
    // Find unique roomIds where user is sender or recipient
    const rooms = await ChatMessage.find({
      $or: [{ senderId: userId }, { recipientId: userId }],
    }).distinct('roomId');

    const activeRooms = await Promise.all(
      rooms.map(async (room) => {
        const lastMsg = await ChatMessage.findOne({ roomId: room }).sort({ createdAt: -1 });
        return {
          roomId: room,
          lastMessage: lastMsg,
        };
      })
    );

    res.json({ success: true, count: activeRooms.length, data: activeRooms });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
