const express = require('express');
const router = express.Router();
const { CurrentLocation, LocationHistory } = require('../models/Location.model');
const { protect } = require('../middleware/auth.middleware');

router.use(protect);

// GET /api/location/latest/:driverId -> last known position
router.get('/latest/:driverId', async (req, res) => {
  try {
    const loc = await CurrentLocation.findOne({ driverId: req.params.driverId });
    res.json({ success: true, data: loc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/location/history/:driverId -> last 50 positions
router.get('/history/:driverId', async (req, res) => {
  try {
    const history = await LocationHistory.find({ driverId: req.params.driverId })
      .sort({ timestamp: -1 })
      .limit(50);
    res.json({ success: true, data: history });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/location/active -> all drivers on active loads
router.get('/active', async (req, res) => {
  try {
    const active = await CurrentLocation.find({ loadId: { $ne: null } });
    res.json({ success: true, count: active.length, data: active });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/location/load/:loadId -> location history for a load
router.get('/load/:loadId', async (req, res) => {
  try {
    const history = await LocationHistory.find({ loadId: req.params.loadId })
      .sort({ timestamp: 1 }); // Sorted oldest to newest for Leaflet Polyline rendering
    res.json({ success: true, count: history.length, data: history });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
