const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  type: {
    type: String,
    enum: [
      'new_load_offer', 'load_assigned', 'load_accepted', 'load_rejected',
      'bid_received', 'bid_accepted', 'bid_rejected', 'bid_countered',
      'driver_en_route', 'driver_at_pickup', 'load_picked_up', 'load_in_transit',
      'driver_at_delivery', 'load_delivered',
      'payment_processed', 'invoice_generated', 'payment_overdue',
      'document_expiring', 'document_approved', 'document_rejected',
      'driver_delayed', 'driver_stopped', 'geofence_pickup', 'geofence_delivery',
      'new_registration', 'account_approved', 'account_suspended',
      'new_message', 'system_alert', 'announcement',
    ],
    required: true,
  },
  title: { type: String, required: true },
  message: { type: String, required: true },
  data: mongoose.Schema.Types.Mixed,
  isRead: { type: Boolean, default: false },
  readAt: Date,
  // Delivery channels
  sentViaEmail: { type: Boolean, default: false },
  sentViaSMS: { type: Boolean, default: false },
  sentViaPush: { type: Boolean, default: false },
  // References
  loadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Load' },
  documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document' },
  paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
}, { timestamps: true });

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
