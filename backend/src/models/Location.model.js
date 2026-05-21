const mongoose = require('mongoose');

// Current location (fast lookup — one doc per driver)
const currentLocationSchema = new mongoose.Schema({
  driverId: { type: String, required: true, unique: true },
  loadId: { type: String },
  latitude: { type: Number, required: true },
  longitude: { type: Number, required: true },
  speed: { type: Number, default: 0 },
  heading: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['on-route', 'delayed', 'stopped'],
    default: 'stopped',
  },
  timestamp: { type: Date, default: Date.now },
}, { timestamps: true });

// Location history (every 30s emit stored here)
const locationHistorySchema = new mongoose.Schema({
  driverId: { type: String, required: true },
  loadId: { type: String },
  latitude: { type: Number, required: true },
  longitude: { type: Number, required: true },
  speed: { type: Number, default: 0 },
  heading: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['on-route', 'delayed', 'stopped'],
    default: 'stopped',
  },
  timestamp: { type: Date, default: Date.now },
}, { timestamps: true });

locationHistorySchema.index({ driverId: 1, timestamp: -1 });
locationHistorySchema.index({ loadId: 1, timestamp: -1 });
currentLocationSchema.index({ driverId: 1 });

const CurrentLocation = mongoose.model('CurrentLocation', currentLocationSchema);
const LocationHistory = mongoose.model('LocationHistory', locationHistorySchema);

module.exports = { CurrentLocation, LocationHistory };
