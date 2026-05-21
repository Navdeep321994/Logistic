const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema({
  street: String,
  city: { type: String, required: true },
  state: { type: String, required: true },
  zip: String,
  country: { type: String, default: 'USA' },
  lat: Number,
  lng: Number,
  fullAddress: String,
}, { _id: false });

const bidSchema = new mongoose.Schema({
  carrierId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amount: { type: Number, required: true },
  notes: String,
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected', 'countered'],
    default: 'pending',
  },
  counterAmount: Number,
  createdAt: { type: Date, default: Date.now },
});

const statusHistorySchema = new mongoose.Schema({
  status: String,
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  notes: String,
  location: { lat: Number, lng: Number },
  timestamp: { type: Date, default: Date.now },
}, { _id: false });

const loadSchema = new mongoose.Schema({
  loadNumber: { type: String, unique: true },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  postedByRole: { type: String, enum: ['broker', 'dealer', 'admin'] },

  // Locations
  pickupLocation: addressSchema,
  deliveryLocation: addressSchema,
  pickupDate: { type: Date, required: true },
  deliveryDate: { type: Date, required: true },
  pickupTime: String,
  deliveryTime: String,

  // Cargo
  commodity: { type: String, required: true },
  weight: { type: Number, required: true }, // lbs
  dimensions: { length: Number, width: Number, height: Number },
  isFragile: { type: Boolean, default: false },
  isHazardous: { type: Boolean, default: false },
  hazmatClass: String,

  // Equipment
  equipmentType: {
    type: String,
    enum: ['flatbed', 'dry_van', 'reefer', 'step_deck', 'lowboy', 'tanker', 'conestoga', 'other'],
    required: true,
  },

  // Pricing
  ratePerMile: Number,
  totalRate: Number,
  budgetMin: Number,
  budgetMax: Number,
  fuelSurcharge: Number,
  detentionRate: Number, // per hour
  currency: { type: String, default: 'USD' },

  // Distance
  totalMiles: Number,

  // Status
  status: {
    type: String,
    enum: ['draft', 'posted', 'bidding', 'assigned', 'dispatched', 'en_route_pickup',
           'at_pickup', 'loaded', 'in_transit', 'at_delivery', 'delivered', 'cancelled', 'disputed'],
    default: 'posted',
  },
  statusHistory: [statusHistorySchema],

  // Assignments
  assignedDriver: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedCarrier: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedDispatcher: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

  // Bidding
  bids: [bidSchema],
  acceptedBid: { type: mongoose.Schema.Types.ObjectId },
  isQuickBook: { type: Boolean, default: false },

  // Documents
  rateConfirmationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document' },
  bolId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document' },
  podId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document' },
  invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document' },

  // Payment
  paymentStatus: {
    type: String,
    enum: ['pending', 'invoiced', 'processing', 'paid', 'overdue'],
    default: 'pending',
  },
  paymentMethod: String,
  paymentType: { type: String, enum: ['quick_pay', 'net_30', 'net_15'], default: 'net_30' },

  // Special instructions
  specialInstructions: String,

  // Favorites
  favoritedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],

  // Driver rating
  driverRating: { type: Number, min: 1, max: 5 },
  driverReview: String,
  ratedAt: Date,

  // Proof of delivery
  podPhoto: String,
  podSignature: String,
  deliveredAt: Date,

  // ETA
  estimatedArrival: Date,

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

// Auto-generate load number
loadSchema.pre('save', async function (next) {
  if (!this.loadNumber) {
    const count = await mongoose.model('Load').countDocuments();
    this.loadNumber = `LT-${String(count + 1).padStart(6, '0')}`;
  }
  next();
});

// Indexes for load board filtering
loadSchema.index({ status: 1, 'pickupLocation.state': 1, 'deliveryLocation.state': 1 });
loadSchema.index({ pickupDate: 1, equipmentType: 1 });
loadSchema.index({ postedBy: 1 });
loadSchema.index({ assignedDriver: 1 });

module.exports = mongoose.model('Load', loadSchema);
