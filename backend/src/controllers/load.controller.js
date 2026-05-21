const Load = require('../models/Load.model');
const User = require('../models/User.model');
const Notification = require('../models/Notification.model');
const { getIO } = require('../config/socket');

// Post a new load
exports.createLoad = async (req, res) => {
  try {
    const loadData = {
      ...req.body,
      postedBy: req.user._id,
      postedByRole: req.user.role,
    };

    // Calculate total rate if rate per mile and miles are present
    if (loadData.ratePerMile && loadData.totalMiles) {
      loadData.totalRate = loadData.ratePerMile * loadData.totalMiles;
    }

    const load = await Load.create(loadData);

    // Notify carrier load board matching active filters (Optional enhancement)
    try {
      const io = getIO();
      io.to('admin_dashboard').emit('load:created', { loadId: load._id, loadNumber: load.loadNumber });
    } catch (_) {}

    res.status(201).json({ success: true, message: 'Load posted successfully.', data: load });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get posted loads with advanced filtering for Load Board
exports.getLoads = async (req, res) => {
  try {
    const {
      status,
      originCity,
      originState,
      destCity,
      destState,
      equipmentType,
      weightMin,
      weightMax,
      ratePerMileMin,
      ratePerMileMax,
      pickupDateFrom,
      pickupDateTo,
      milesMax,
    } = req.query;

    const filter = {};

    // Standard filters
    if (status) {
      filter.status = status;
    } else {
      filter.status = { $ne: 'draft' };
    }

    // Origin/Destination Address filters
    if (originCity) filter['pickupLocation.city'] = new RegExp(originCity, 'i');
    if (originState) filter['pickupLocation.state'] = originState.toUpperCase();
    if (destCity) filter['deliveryLocation.city'] = new RegExp(destCity, 'i');
    if (destState) filter['deliveryLocation.state'] = destState.toUpperCase();

    // Equipment Filter
    if (equipmentType) filter.equipmentType = equipmentType;

    // Weight Range Filter
    if (weightMin || weightMax) {
      filter.weight = {};
      if (weightMin) filter.weight.$gte = Number(weightMin);
      if (weightMax) filter.weight.$lte = Number(weightMax);
    }

    // Rate filter
    if (ratePerMileMin || ratePerMileMax) {
      filter.ratePerMile = {};
      if (ratePerMileMin) filter.ratePerMile.$gte = Number(ratePerMileMin);
      if (ratePerMileMax) filter.ratePerMile.$lte = Number(ratePerMileMax);
    }

    // Pickup Date Range Filter
    if (pickupDateFrom || pickupDateTo) {
      filter.pickupDate = {};
      if (pickupDateFrom) filter.pickupDate.$gte = new Date(pickupDateFrom);
      if (pickupDateTo) filter.pickupDate.$lte = new Date(pickupDateTo);
    }

    // Miles range
    if (milesMax) {
      filter.totalMiles = { $lte: Number(milesMax) };
    }

    // If driver, only show loads matching their assignment OR active posted loads
    if (req.user.role === 'driver') {
      filter.$or = [
        { status: 'posted' },
        { assignedDriver: req.user._id },
      ];
    } else if (req.user.role === 'broker') {
      // Brokers see all, but can filter their own
      if (req.query.myLoads === 'true') {
        filter.postedBy = req.user._id;
      }
    } else if (req.user.role === 'dealer') {
      // Shippers only see loads they posted
      filter.postedBy = req.user._id;
    }

    const loads = await Load.find(filter)
      .populate('postedBy', 'firstName lastName profile')
      .populate('assignedDriver', 'firstName lastName profile')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: loads.length, data: loads });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get single load
exports.getLoadById = async (req, res) => {
  try {
    const load = await Load.findById(req.params.id)
      .populate('postedBy', 'firstName lastName profile avatar')
      .populate('assignedDriver', 'firstName lastName profile avatar driverStatus')
      .populate('assignedCarrier', 'firstName lastName profile')
      .populate('assignedDispatcher', 'firstName lastName profile');

    if (!load) return res.status(404).json({ success: false, message: 'Load shipment not found' });
    res.json({ success: true, data: load });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Update Load Details
exports.updateLoad = async (req, res) => {
  try {
    const load = await Load.findById(req.params.id);
    if (!load) return res.status(404).json({ success: false, message: 'Load not found' });

    // Validate ownership
    if (load.postedBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Unauthorized modification' });
    }

    const updatedLoad = await Load.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    res.json({ success: true, message: 'Load shipment updated successfully', data: updatedLoad });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Update Load Status
exports.updateLoadStatus = async (req, res) => {
  try {
    const { status, notes, latitude, longitude } = req.body;
    const load = await Load.findById(req.params.id);
    if (!load) return res.status(404).json({ success: false, message: 'Load not found' });

    // Status permission guard
    if (req.user.role === 'driver' && load.assignedDriver.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Unauthorized driver status update' });
    }

    load.status = status;
    load.statusHistory.push({
      status,
      updatedBy: req.user._id,
      notes: notes || `Load transitioned to status: ${status}`,
      location: latitude && longitude ? { lat: latitude, lng: longitude } : undefined,
      timestamp: new Date(),
    });

    if (status === 'delivered') {
      load.deliveredAt = new Date();
    }

    await load.save();

    // Notify broker + dealer via Socket.io
    try {
      const io = getIO();
      io.to(`load_${load._id}`).emit('status:update', {
        loadId: load._id,
        status,
        message: `Load ${load.loadNumber} status updated to: ${status.replace('_', ' ')}`,
      });
      io.to('admin_dashboard').emit('status:update', { loadId: load._id, status });
      io.to('dispatcher_panel').emit('status:update', { loadId: load._id, status });
    } catch (_) {}

    // Send notifications to stakeholders
    const notifications = [];
    
    // Notify Shipper/Dealer
    if (req.user.role !== 'dealer' && load.postedByRole === 'dealer') {
      notifications.push({
        recipientId: load.postedBy,
        type: `load_${status}`,
        title: `Load ${status.toUpperCase().replace('_', ' ')}`,
        message: `Your shipment request ${load.loadNumber} has been updated to: ${status.toUpperCase().replace('_', ' ')}.`,
        loadId: load._id,
      });
    }

    // Notify Driver of assigned/dispatched status
    if (status === 'dispatched' && load.assignedDriver) {
      notifications.push({
        recipientId: load.assignedDriver,
        type: 'load_assigned',
        title: 'New Dispatched Load',
        message: `Dispatcher has dispatched load ${load.loadNumber} for your transport.`,
        loadId: load._id,
      });
    }

    if (notifications.length > 0) {
      await Notification.create(notifications);
    }

    res.json({ success: true, message: `Load status updated to ${status}`, data: load });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Toggle Favorite Load
exports.favoriteLoad = async (req, res) => {
  try {
    const load = await Load.findById(req.params.id);
    if (!load) return res.status(404).json({ success: false, message: 'Load not found' });

    const index = load.favoritedBy.indexOf(req.user._id);
    if (index === -1) {
      load.favoritedBy.push(req.user._id);
      await load.save();
      res.json({ success: true, isFavorited: true, message: 'Load added to favorites' });
    } else {
      load.favoritedBy.splice(index, 1);
      await load.save();
      res.json({ success: true, isFavorited: false, message: 'Load removed from favorites' });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get User Favorites
exports.getFavorites = async (req, res) => {
  try {
    const loads = await Load.find({ favoritedBy: req.user._id })
      .populate('postedBy', 'firstName lastName profile')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: loads.length, data: loads });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
