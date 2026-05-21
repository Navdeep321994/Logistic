const jwt = require('jsonwebtoken');
const speakeasy = require('speakeasy');
const qrcode = require('qrcode');
const User = require('../models/User.model');
const Notification = require('../models/Notification.model');
const { getIO } = require('../config/socket');

const generateTokens = (userId, role) => {
  const accessToken = jwt.sign({ userId, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });
  const refreshToken = jwt.sign({ userId, role }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  });
  return { accessToken, refreshToken };
};

// ── Register ──────────────────────────────────────────────────────────────
exports.register = async (req, res) => {
  try {
    const { firstName, lastName, email, password, role, profile } = req.body;
    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ success: false, message: 'Email already registered.' });

    const isAutoApproved = role === 'driver' || role === 'dispatcher';
    const user = await User.create({
      firstName, lastName, email, password, role,
      profile: profile || {},
      status: isAutoApproved ? 'approved' : 'pending',
      isApproved: isAutoApproved,
    });

    // Notify admin of new registration (non-auto-approved)
    if (!isAutoApproved) {
      try {
        const io = getIO();
        io.to('admin_dashboard').emit('notification:new', {
          type: 'new_registration',
          message: `New ${role} registration: ${firstName} ${lastName}`,
          userId: user._id,
        });
      } catch (_) {}
    }

    const { accessToken, refreshToken } = generateTokens(user._id, user.role);
    const expiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    user.refreshToken = refreshToken;
    user.refreshTokenExpiry = expiry;
    await user.save({ validateBeforeSave: false });

    res.status(201).json({
      success: true,
      message: 'Registration successful.',
      data: {
        accessToken,
        refreshToken,
        user: {
          _id: user._id, firstName, lastName, email,
          role: user.role, status: user.status, profile: user.profile,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Login ─────────────────────────────────────────────────────────────────
exports.login = async (req, res) => {
  try {
    const { email, password, twoFactorCode } = req.body;
    const user = await User.findOne({ email }).select('+password +twoFactorSecret +refreshToken');
    if (!user) return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    if (!user.isActive) return res.status(403).json({ success: false, message: 'Account is deactivated.' });

    const isMatch = await user.comparePassword(password);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Invalid credentials.' });

    // 2FA check for admin/broker
    if (user.twoFactorEnabled && (user.role === 'admin' || user.role === 'broker')) {
      if (!twoFactorCode) {
        return res.status(200).json({ success: true, requiresTwoFactor: true, message: '2FA code required.' });
      }
      const verified = speakeasy.totp.verify({
        secret: user.twoFactorSecret,
        encoding: 'base32',
        token: twoFactorCode,
        window: 1,
      });
      if (!verified) return res.status(401).json({ success: false, message: 'Invalid 2FA code.' });
    }

    const { accessToken, refreshToken } = generateTokens(user._id, user.role);
    user.refreshToken = refreshToken;
    user.refreshTokenExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    res.json({
      success: true,
      message: 'Login successful.',
      data: {
        accessToken, refreshToken,
        user: {
          _id: user._id, firstName: user.firstName, lastName: user.lastName,
          email: user.email, role: user.role, status: user.status,
          profile: user.profile, avatar: user.avatar,
          twoFactorEnabled: user.twoFactorEnabled,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Refresh Token ─────────────────────────────────────────────────────────
exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(401).json({ success: false, message: 'No refresh token.' });

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.userId).select('+refreshToken +refreshTokenExpiry');
    if (!user || user.refreshToken !== refreshToken) {
      return res.status(401).json({ success: false, message: 'Invalid refresh token.' });
    }
    if (user.refreshTokenExpiry < new Date()) {
      return res.status(401).json({ success: false, message: 'Refresh token expired. Please log in again.' });
    }

    const tokens = generateTokens(user._id, user.role);
    user.refreshToken = tokens.refreshToken;
    user.refreshTokenExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await user.save({ validateBeforeSave: false });

    res.json({ success: true, data: tokens });
  } catch (err) {
    res.status(401).json({ success: false, message: 'Invalid or expired refresh token.' });
  }
};

// ── Logout ────────────────────────────────────────────────────────────────
exports.logout = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { refreshToken: null, refreshTokenExpiry: null });
    res.json({ success: true, message: 'Logged out successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Setup 2FA ─────────────────────────────────────────────────────────────
exports.setup2FA = async (req, res) => {
  try {
    const secret = speakeasy.generateSecret({ name: `LogiTrack (${req.user.email})` });
    const qrCodeUrl = await qrcode.toDataURL(secret.otpauth_url);
    await User.findByIdAndUpdate(req.user._id, { twoFactorSecret: secret.base32 });
    res.json({ success: true, data: { secret: secret.base32, qrCode: qrCodeUrl } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Verify & Enable 2FA ───────────────────────────────────────────────────
exports.enable2FA = async (req, res) => {
  try {
    const { token } = req.body;
    const user = await User.findById(req.user._id).select('+twoFactorSecret');
    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret, encoding: 'base32', token, window: 1,
    });
    if (!verified) return res.status(400).json({ success: false, message: 'Invalid verification code.' });
    user.twoFactorEnabled = true;
    await user.save({ validateBeforeSave: false });
    res.json({ success: true, message: '2FA enabled successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Disable 2FA ───────────────────────────────────────────────────────────
exports.disable2FA = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { twoFactorEnabled: false, twoFactorSecret: null });
    res.json({ success: true, message: '2FA disabled.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Get Profile ───────────────────────────────────────────────────────────
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Update Profile ────────────────────────────────────────────────────────
exports.updateProfile = async (req, res) => {
  try {
    const { firstName, lastName, profile, notificationPrefs } = req.body;
    const updates = {};
    if (firstName) updates.firstName = firstName;
    if (lastName) updates.lastName = lastName;
    if (profile) updates.profile = { ...req.user.profile?.toObject(), ...profile };
    if (notificationPrefs) updates.notificationPrefs = notificationPrefs;
    if (req.file) updates.avatar = `/uploads/${req.user.role}/${req.file.filename}`;

    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true });
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Change Password ───────────────────────────────────────────────────────
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) return res.status(400).json({ success: false, message: 'Current password incorrect.' });
    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Password changed successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
