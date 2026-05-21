const User = require('../models/User.model');
const Load = require('../models/Load.model');
const Payment = require('../models/Payment.model');
const Document = require('../models/Document.model');
const Notification = require('../models/Notification.model');
const { getIO } = require('../config/socket');

// Fetch dashboard analytical KPIs
exports.getDashboardKPIs = async (req, res) => {
  try {
    // 1. Total loads counts (today, week, month)
    const totalLoads = await Load.countDocuments();
    const activeLoads = await Load.countDocuments({ status: { $in: ['dispatched', 'en_route_pickup', 'at_pickup', 'loaded', 'in_transit', 'at_delivery'] } });
    
    // 2. Active drivers on the road
    const activeDrivers = await User.countDocuments({ role: 'driver', driverStatus: 'on_load' });
    const totalDrivers = await User.countDocuments({ role: 'driver' });

    // 3. Financial revenue metrics (Stripe Paid Invoices sum)
    const paidInvoices = await Payment.find({ status: 'paid' });
    const revenueProcessed = paidInvoices.reduce((acc, inv) => acc + inv.totalAmount, 0);

    // 4. Verification approvals queue length
    const pendingUserApprovals = await User.countDocuments({ status: 'pending' });
    const pendingDocApprovals = await Document.countDocuments({ status: 'pending' });

    res.json({
      success: true,
      data: {
        loads: {
          total: totalLoads,
          active: activeLoads,
        },
        drivers: {
          active: activeDrivers,
          total: totalDrivers,
        },
        revenue: {
          processed: revenueProcessed,
        },
        approvals: {
          users: pendingUserApprovals,
          documents: pendingDocApprovals,
          total: pendingUserApprovals + pendingDocApprovals,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Approve user account (change status to 'approved', approve = true)
exports.approveUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    user.status = 'approved';
    user.isApproved = true;
    await user.save({ validateBeforeSave: false });

    // Notification to User
    await Notification.create({
      recipientId: user._id,
      type: 'account_approved',
      title: 'Account Verified!',
      message: 'Congratulations! Your carrier partner credentials have been fully approved. You can now bid and book loads.',
    });

    res.json({ success: true, message: 'User approved successfully.', data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Suspend/Deactivate user account
exports.suspendUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    user.status = 'suspended';
    user.isActive = false;
    await user.save({ validateBeforeSave: false });

    // Notification to User
    await Notification.create({
      recipientId: user._id,
      type: 'account_suspended',
      title: 'Account Suspended',
      message: 'Your account has been temporarily suspended by the security admin desk. Please contact support.',
    });

    res.json({ success: true, message: 'User suspended successfully.', data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Broadcast System Announcement to All Users
exports.broadcastAnnouncement = async (req, res) => {
  try {
    const { title, message } = req.body;

    const allUsers = await User.find({ isActive: true });
    
    // Save notifications to DB
    const announcements = allUsers.map((user) => ({
      recipientId: user._id,
      type: 'announcement',
      title,
      message,
    }));
    await Notification.create(announcements);

    // Broadcast to sockets
    try {
      const io = getIO();
      io.emit('announcement', { title, message });
    } catch (_) {}

    res.json({ success: true, message: `System announcement broadcasted to ${allUsers.length} users.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
