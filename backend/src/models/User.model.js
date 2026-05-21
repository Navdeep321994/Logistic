const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const profileSchema = new mongoose.Schema({
  companyName: String,
  mcNumber: String,
  dotNumber: String,
  phone: String,
  address: String,
  city: String,
  state: String,
  zip: String,
  country: { type: String, default: 'USA' },
  // Driver specific
  licenseNumber: String,
  licenseExpiry: Date,
  truckType: String,
  truckNumber: String,
  trailerNumber: String,
  // Rating
  safetyRating: { type: Number, default: 0, min: 0, max: 5 },
  totalRatings: { type: Number, default: 0 },
  // Insurance
  insuranceProvider: String,
  insuranceExpiry: Date,
  insuranceCoverage: Number,
});

const userSchema = new mongoose.Schema({
  firstName: { type: String, required: true, trim: true },
  lastName: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: {
    type: String,
    enum: ['admin', 'broker', 'dealer', 'driver', 'dispatcher'],
    required: true,
  },
  profile: profileSchema,
  avatar: String,
  isVerified: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  isApproved: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ['pending', 'approved', 'suspended', 'rejected'],
    default: 'pending',
  },
  // Driver specific
  driverStatus: {
    type: String,
    enum: ['available', 'on_load', 'off_duty', 'out_of_service'],
    default: 'available',
  },
  currentLoadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Load' },
  // 2FA
  twoFactorEnabled: { type: Boolean, default: false },
  twoFactorSecret: { type: String, select: false },
  // Refresh token
  refreshToken: { type: String, select: false },
  refreshTokenExpiry: Date,
  // FCM
  fcmToken: String,
  // Notifications
  notificationPrefs: {
    email: { type: Boolean, default: true },
    sms: { type: Boolean, default: true },
    push: { type: Boolean, default: true },
  },
  lastLogin: Date,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

// Hash password before save
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Virtual: full name
userSchema.virtual('fullName').get(function () {
  return `${this.firstName} ${this.lastName}`;
});

userSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('User', userSchema);
