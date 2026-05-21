const User = require('../models/User.model');

// Get all users with filters
exports.getUsers = async (req, res) => {
  try {
    const { role, status } = req.query;
    const filter = {};
    if (role) filter.role = role;
    if (status) filter.status = status;

    const users = await User.find(filter).select('-password');
    res.json({ success: true, count: users.length, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get single user by ID
exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Update user details (for Admin)
exports.updateUser = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Delete or Suspend user
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, message: 'User deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Update Driver Status (available, on_load, off_duty, out_of_service)
exports.updateDriverStatus = async (req, res) => {
  try {
    const { driverStatus } = req.body;
    if (!['available', 'on_load', 'off_duty', 'out_of_service'].includes(driverStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid driver status' });
    }

    const driver = await User.findByIdAndUpdate(
      req.user._id,
      { driverStatus },
      { new: true }
    );
    res.json({ success: true, message: `Driver status updated to ${driverStatus}`, data: driver });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
