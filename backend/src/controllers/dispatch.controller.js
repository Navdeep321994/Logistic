const Load = require('../models/Load.model');
const User = require('../models/User.model');
const { CurrentLocation } = require('../models/Location.model');
const Notification = require('../models/Notification.model');
const { getIO } = require('../config/socket');

// Haversine formula (km)
function getDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Get all drivers with live location join
exports.getDrivers = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = { role: 'driver' };
    if (status) filter.driverStatus = status;

    const drivers = await User.find(filter).select('-password');
    const driversWithLocation = await Promise.all(
      drivers.map(async (drv) => {
        const loc = await CurrentLocation.findOne({ driverId: drv._id.toString() });
        return {
          ...drv.toObject(),
          location: loc || null,
        };
      })
    );

    res.json({ success: true, count: driversWithLocation.length, data: driversWithLocation });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Manually assign a load to a driver
exports.assignLoad = async (req, res) => {
  try {
    const { loadId, driverId } = req.body;

    const load = await Load.findById(loadId);
    if (!load) return res.status(404).json({ success: false, message: 'Load not found' });

    const driver = await User.findById(driverId);
    if (!driver || driver.role !== 'driver') {
      return res.status(400).json({ success: false, message: 'Invalid driver for assignment' });
    }

    load.assignedDriver = driver._id;
    load.status = 'dispatched';
    load.statusHistory.push({
      status: 'dispatched',
      updatedBy: req.user._id,
      notes: `Load assigned manually to driver ${driver.firstName} ${driver.lastName}.`,
      timestamp: new Date(),
    });

    await load.save();

    // Mark driver as occupied (on load)
    driver.driverStatus = 'on_load';
    driver.currentLoadId = load._id;
    await driver.save();

    // Notify driver via socket
    try {
      const io = getIO();
      io.to(`driver_${driver._id}`).emit('load:assigned', { loadId: load._id, loadNumber: load.loadNumber });
      io.to('admin_dashboard').emit('load:assigned', { loadId: load._id });
    } catch (_) {}

    // In-app Notification to Driver
    await Notification.create({
      recipientId: driver._id,
      type: 'load_assigned',
      title: 'New Load Assignment!',
      message: `You have been assigned to transport Load ${load.loadNumber} from ${load.pickupLocation.city} to ${load.deliveryLocation.city}.`,
      loadId: load._id,
    });

    res.json({ success: true, message: `Load assigned to driver ${driver.firstName} successfully.`, data: load });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Auto-assign driver by proximity
exports.autoAssign = async (req, res) => {
  try {
    const { loadId } = req.body;
    const load = await Load.findById(loadId);
    if (!load) return res.status(404).json({ success: false, message: 'Load not found' });

    if (!load.pickupLocation || !load.pickupLocation.lat || !load.pickupLocation.lng) {
      return res.status(400).json({ success: false, message: 'Pickup coordinates are required for proximity assignment.' });
    }

    // Find all available drivers
    const availableDrivers = await User.find({ role: 'driver', driverStatus: 'available' });
    if (availableDrivers.length === 0) {
      return res.status(404).json({ success: false, message: 'No available drivers found in network.' });
    }

    // Map and calculate distance
    const driverDistances = [];
    for (const drv of availableDrivers) {
      const loc = await CurrentLocation.findOne({ driverId: drv._id.toString() });
      if (loc) {
        const dist = getDistanceKm(loc.latitude, loc.longitude, load.pickupLocation.lat, load.pickupLocation.lng);
        driverDistances.push({ driver: drv, distance: dist });
      }
    }

    if (driverDistances.length === 0) {
      return res.status(404).json({ success: false, message: 'No available drivers with active location broadcasts.' });
    }

    // Sort by distance and pick closest
    driverDistances.sort((a, b) => a.distance - b.distance);
    const closestDriver = driverDistances[0].driver;

    // Assign Load
    load.assignedDriver = closestDriver._id;
    load.status = 'dispatched';
    load.statusHistory.push({
      status: 'dispatched',
      updatedBy: req.user._id,
      notes: `Load automatically assigned to closest driver ${closestDriver.firstName} ${closestDriver.lastName} (Distance: ${driverDistances[0].distance.toFixed(2)} km).`,
      timestamp: new Date(),
    });
    await load.save();

    // Mark driver status
    closestDriver.driverStatus = 'on_load';
    closestDriver.currentLoadId = load._id;
    await closestDriver.save();

    // Socket alert & Notification
    try {
      const io = getIO();
      io.to(`driver_${closestDriver._id}`).emit('load:assigned', { loadId: load._id, loadNumber: load.loadNumber });
    } catch (_) {}

    await Notification.create({
      recipientId: closestDriver._id,
      type: 'load_assigned',
      title: 'Auto Load Assignment',
      message: `You have been automatically assigned to Load ${load.loadNumber} (Closest proximity).`,
      loadId: load._id,
    });

    res.json({
      success: true,
      message: `Load auto-assigned to driver ${closestDriver.firstName} (${driverDistances[0].distance.toFixed(2)} km away).`,
      data: load,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Report Dispatch Exceptions (e.g. breakdown, delay, load rejection)
exports.reportException = async (req, res) => {
  try {
    const { loadId, exceptionType, notes } = req.body;
    const load = await Load.findById(loadId);
    if (!load) return res.status(404).json({ success: false, message: 'Load not found' });

    load.status = 'disputed';
    load.statusHistory.push({
      status: 'disputed',
      updatedBy: req.user._id,
      notes: `EXCEPTION ENCOUNTERED [${exceptionType}]: ${notes}`,
      timestamp: new Date(),
    });
    await load.save();

    // Notify dispatcher & admin
    try {
      const io = getIO();
      io.to('dispatcher_panel').emit('exception:alert', { loadId, exceptionType, notes });
      io.to('admin_dashboard').emit('exception:alert', { loadId, exceptionType, notes });
    } catch (_) {}

    // Find dispatchers
    const dispatchers = await User.find({ role: 'dispatcher' });
    const alerts = dispatchers.map((disp) => ({
      recipientId: disp._id,
      type: 'system_alert',
      title: 'Active Load Exception',
      message: `Load ${load.loadNumber} reports exception (${exceptionType}): ${notes}`,
      loadId,
    }));
    await Notification.create(alerts);

    res.json({ success: true, message: 'Exception registered and alert emitted to dispatch panel.', data: load });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Report Hours of Service (HOS) logs for driver
exports.reportHOS = async (req, res) => {
  try {
    const { onDutyHours, drivingHours, sleepingHours, complianceNotes } = req.body;
    // We update this inside driver profile
    const driver = await User.findById(req.user._id);
    if (!driver) return res.status(404).json({ success: false, message: 'Driver not found' });

    driver.profile = {
      ...driver.profile.toObject(),
      hosLogs: {
        onDutyHours,
        drivingHours,
        sleepingHours,
        complianceNotes,
        lastUpdated: new Date(),
      },
    };
    await driver.save();

    res.json({ success: true, message: 'HOS logs submitted successfully.', data: driver });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
