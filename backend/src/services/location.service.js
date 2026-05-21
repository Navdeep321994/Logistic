const { CurrentLocation, LocationHistory } = require('../models/Location.model');
const Load = require('../models/Load.model');
const User = require('../models/User.model');
const Notification = require('../models/Notification.model');

// Haversine formula to calculate distance between two coordinates in km
function getDistanceKm(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return Infinity;
  const R = 6371; // Radius of earth in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Save Location ────────────────────────────────────────────────────────────
exports.saveLocation = async (data) => {
  const { driverId, loadId, latitude, longitude, speed, heading, status } = data;
  const timestamp = new Date();

  // 1. Keep latest location in separate collection for fast lookup
  await CurrentLocation.findOneAndUpdate(
    { driverId },
    { driverId, loadId, latitude, longitude, speed, heading, status, timestamp },
    { upsert: true, new: true }
  );

  // 2. Save history track
  await LocationHistory.create({
    driverId,
    loadId,
    latitude,
    longitude,
    speed,
    heading,
    status,
    timestamp,
  });
};

// ── Geofence & Delay Rules Check ──────────────────────────────────────────────
exports.checkGeofence = async (io, locationData) => {
  const { driverId, loadId, latitude, longitude, speed } = locationData;

  const load = await Load.findById(loadId);
  if (!load) return;

  const pickupZoneRadiusKm = 0.5; // 500 meters
  const deliveryZoneRadiusKm = 0.5; // 500 meters

  // Get distance to Pickup
  if (load.pickupLocation && load.pickupLocation.lat && load.pickupLocation.lng) {
    const distanceToPickup = getDistanceKm(
      latitude,
      longitude,
      load.pickupLocation.lat,
      load.pickupLocation.lng
    );

    // Enter pickup zone: trigger AT_PICKUP alert
    if (distanceToPickup <= pickupZoneRadiusKm) {
      if (['posted', 'assigned', 'dispatched', 'en_route_pickup'].includes(load.status)) {
        load.status = 'at_pickup';
        load.statusHistory.push({
          status: 'at_pickup',
          notes: 'Driver automatically detected at pickup geofence.',
          timestamp: new Date(),
        });
        await load.save();

        // Broadcast Socket Alert
        io.to(`load_${loadId}`).emit('alert:geofence', {
          type: 'AT_PICKUP',
          loadId,
          message: `Driver entered pickup geofence zone.`,
        });
        io.to('admin_dashboard').emit('alert:geofence', {
          type: 'AT_PICKUP',
          loadId,
          message: `Load ${load.loadNumber}: Driver at pickup zone.`,
        });
        io.to('dispatcher_panel').emit('alert:geofence', {
          type: 'AT_PICKUP',
          loadId,
          message: `Load ${load.loadNumber}: Driver at pickup zone.`,
        });

        // Save Notifications
        await Notification.create([
          {
            recipientId: load.postedBy,
            type: 'geofence_pickup',
            title: 'Driver Arrived at Pickup',
            message: `Load ${load.loadNumber} - Driver has arrived at the pickup location.`,
            loadId,
          },
        ]);
      }
    }
  }

  // Get distance to Delivery
  if (load.deliveryLocation && load.deliveryLocation.lat && load.deliveryLocation.lng) {
    const distanceToDelivery = getDistanceKm(
      latitude,
      longitude,
      load.deliveryLocation.lat,
      load.deliveryLocation.lng
    );

    // Enter delivery zone: trigger AT_DELIVERY alert
    if (distanceToDelivery <= deliveryZoneRadiusKm) {
      if (['loaded', 'in_transit'].includes(load.status)) {
        load.status = 'at_delivery';
        load.statusHistory.push({
          status: 'at_delivery',
          notes: 'Driver automatically detected at delivery geofence.',
          timestamp: new Date(),
        });
        await load.save();

        // Broadcast Socket Alert
        io.to(`load_${loadId}`).emit('alert:geofence', {
          type: 'AT_DELIVERY',
          loadId,
          message: `Driver entered delivery geofence zone.`,
        });
        io.to('admin_dashboard').emit('alert:geofence', {
          type: 'AT_DELIVERY',
          loadId,
          message: `Load ${load.loadNumber}: Driver at delivery zone.`,
        });
        io.to('dispatcher_panel').emit('alert:geofence', {
          type: 'AT_DELIVERY',
          loadId,
          message: `Load ${load.loadNumber}: Driver at delivery zone.`,
        });

        // Save Notifications
        await Notification.create([
          {
            recipientId: load.postedBy,
            type: 'geofence_delivery',
            title: 'Driver Arrived at Destination',
            message: `Load ${load.loadNumber} - Driver has arrived at the delivery destination.`,
            loadId,
          },
        ]);
      }
    }
  }

  // Stopped for more than 30 minutes (LONG_STOP check)
  if (speed === 0) {
    const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
    // Find history of last 30 minutes
    const historicalLocations = await LocationHistory.find({
      driverId,
      timestamp: { $gte: thirtyMinsAgo },
    }).sort({ timestamp: 1 });

    if (historicalLocations.length >= 10) {
      const allStopped = historicalLocations.every((loc) => loc.speed === 0);
      if (allStopped) {
        // Send a LONG_STOP alert to dispatcher
        io.to('dispatcher_panel').emit('alert:geofence', {
          type: 'LONG_STOP',
          driverId,
          message: `Driver ${driverId} has been stopped for over 30 minutes!`,
        });
        io.to('admin_dashboard').emit('alert:geofence', {
          type: 'LONG_STOP',
          driverId,
          message: `Driver ${driverId} has been stopped for over 30 minutes!`,
        });

        // Find dispatchers to alert
        const dispatchers = await User.find({ role: 'dispatcher' });
        const alerts = dispatchers.map((disp) => ({
          recipientId: disp._id,
          type: 'driver_stopped',
          title: 'Prolonged Driver Stop Alert',
          message: `Driver ${driverId} has been stationary for over 30 minutes. Exception handling may be required.`,
        }));
        if (alerts.length > 0) {
          await Notification.create(alerts);
        }
      }
    }
  }
};
