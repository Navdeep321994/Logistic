const mongoose = require('mongoose');

const loadAlertSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  filters: {
    originState: String,
    originCity: String,
    destState: String,
    destCity: String,
    equipmentTypes: [String],
    weightMin: Number,
    weightMax: Number,
    ratePerMileMin: Number,
    ratePerMileMax: Number,
    pickupDateFrom: Date,
    pickupDateTo: Date,
    maxMiles: Number,
  },
  isActive: { type: Boolean, default: true },
  notifyViaEmail: { type: Boolean, default: true },
  notifyViaPush: { type: Boolean, default: true },
  lastTriggered: Date,
}, { timestamps: true });

module.exports = mongoose.model('LoadAlert', loadAlertSchema);
