const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const LocationService = require('../services/location.service');
const ChatMessage = require('../models/ChatMessage.model');

let io;

const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: [process.env.CLIENT_URL, 'http://localhost:3000', 'http://localhost:19006'],
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Auth middleware for socket
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) return next(new Error('Authentication error'));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded;
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, role } = socket.user;
    console.log(`🔌 Socket connected: ${userId} [${role}]`);

    // ── Driver joins own room ──────────────────────────────────────────────
    socket.on('driver:join', ({ driverId }) => {
      socket.join(`driver_${driverId}`);
      console.log(`Driver ${driverId} joined room driver_${driverId}`);
    });

    // ── Broker / Dealer watches a load ────────────────────────────────────
    socket.on('watch:load', ({ loadId }) => {
      socket.join(`load_${loadId}`);
      console.log(`User ${userId} watching load_${loadId}`);
    });

    // ── Admin joins fleet dashboard ────────────────────────────────────────
    socket.on('admin:join', () => {
      socket.join('admin_dashboard');
      console.log(`Admin ${userId} joined admin_dashboard`);
    });

    // ── Dispatcher joins panel ────────────────────────────────────────────
    socket.on('dispatcher:join', () => {
      socket.join('dispatcher_panel');
    });

    // ── Driver emits GPS location ─────────────────────────────────────────
    socket.on('driver:location', async (data) => {
      try {
        const { driverId, loadId, latitude, longitude, speed, heading } = data;

        // Determine status
        let status = 'on-route';
        if (speed === 0) status = 'stopped';
        else if (speed > 0 && speed < 5) status = 'delayed';

        const locationData = { driverId, loadId, latitude, longitude, speed, heading, status };

        // Save to DB
        await LocationService.saveLocation(locationData);

        // Broadcast to load room (broker + dealer watching)
        io.to(`load_${loadId}`).emit('location:update', { ...locationData, timestamp: new Date() });

        // Broadcast to admin fleet map
        io.to('admin_dashboard').emit('location:update', { ...locationData, timestamp: new Date() });

        // Broadcast to dispatcher
        io.to('dispatcher_panel').emit('location:update', { ...locationData, timestamp: new Date() });

        // Geofence check
        if (loadId) {
          await LocationService.checkGeofence(io, locationData);
        }
      } catch (err) {
        console.error('Location error:', err.message);
      }
    });

    // ── Chat messages ─────────────────────────────────────────────────────
    socket.on('chat:send', async ({ roomId, message, recipientId }) => {
      try {
        const msg = await ChatMessage.create({
          senderId: userId,
          senderRole: role,
          roomId,
          recipientId,
          message,
        });

        io.to(roomId).emit('chat:message', {
          _id: msg._id,
          senderId: userId,
          senderRole: role,
          message,
          roomId,
          createdAt: msg.createdAt,
        });
      } catch (err) {
        console.error('Chat error:', err.message);
      }
    });

    socket.on('chat:join', ({ roomId }) => {
      socket.join(roomId);
    });

    // ── Notifications ─────────────────────────────────────────────────────
    socket.on('notification:read', ({ notificationId }) => {
      socket.emit('notification:confirmed', { notificationId });
    });

    socket.on('disconnect', () => {
      console.log(`🔌 Socket disconnected: ${userId}`);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) throw new Error('Socket.io not initialized');
  return io;
};

module.exports = { initSocket, getIO };
