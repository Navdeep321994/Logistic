const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  invoiceNumber: { type: String, unique: true },
  loadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Load', required: true },
  payerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },   // broker/dealer
  payeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },   // carrier/driver

  // Invoice breakdown
  baseRate: { type: Number, required: true },
  ratePerMile: Number,
  totalMiles: Number,
  fuelSurcharge: { type: Number, default: 0 },
  detentionCharges: { type: Number, default: 0 },
  detentionHours: Number,
  quickPayFee: { type: Number, default: 0 },
  platformFee: { type: Number, default: 0 },
  totalAmount: { type: Number, required: true },
  currency: { type: String, default: 'USD' },

  // Payment terms
  paymentType: {
    type: String,
    enum: ['quick_pay', 'net_30', 'net_15'],
    default: 'net_30',
  },
  dueDate: Date,

  // Status
  status: {
    type: String,
    enum: ['pending', 'invoiced', 'processing', 'paid', 'overdue', 'disputed', 'refunded'],
    default: 'pending',
  },

  // Payment method
  paymentMethod: {
    type: String,
    enum: ['ach', 'wire', 'check', 'stripe'],
  },

  // Stripe/payment processor
  stripePaymentIntentId: String,
  stripeTransferId: String,
  dwollaTransferId: String,

  // Dates
  invoicedAt: Date,
  paidAt: Date,

  // PDF
  invoicePdfUrl: String,

  notes: String,
}, { timestamps: true });

// Auto-generate invoice number
paymentSchema.pre('save', async function (next) {
  if (!this.invoiceNumber) {
    const count = await mongoose.model('Payment').countDocuments();
    this.invoiceNumber = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;
  }
  next();
});

paymentSchema.index({ payerId: 1, status: 1 });
paymentSchema.index({ payeeId: 1, status: 1 });
paymentSchema.index({ loadId: 1 });

module.exports = mongoose.model('Payment', paymentSchema);
