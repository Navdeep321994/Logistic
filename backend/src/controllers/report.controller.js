const Load = require('../models/Load.model');
const Payment = require('../models/Payment.model');

// Daily Dispatch Operations Report
exports.getDispatchReport = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const activeCount = await Load.countDocuments({ status: { $in: ['assigned', 'dispatched', 'in_transit'] } });
    const deliveredToday = await Load.countDocuments({ status: 'delivered', deliveredAt: { $gte: today } });
    const cancelledCount = await Load.countDocuments({ status: 'cancelled' });

    const activeLoads = await Load.find({ status: 'in_transit' });
    const totalMileageActive = activeLoads.reduce((acc, l) => acc + (l.totalMiles || 0), 0);

    res.json({
      success: true,
      data: {
        activeShipments: activeCount,
        deliveredToday,
        cancelledTotal: cancelledCount,
        activeTransitMileage: totalMileageActive,
        timestamp: new Date(),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Financial Performance Audits Report
exports.getFinancialReport = async (req, res) => {
  try {
    const payments = await Payment.find({ status: 'paid' });

    const grossRevenue = payments.reduce((acc, p) => acc + (p.baseRate || 0) + (p.fuelSurcharge || 0) + (p.detentionCharges || 0), 0);
    const platformFees = payments.reduce((acc, p) => acc + (p.platformFee || 0) + (p.quickPayFee || 0), 0);
    const payoutTotal = grossRevenue - platformFees;

    // Rate per mile average
    const loadsWithMiles = await Load.find({ status: 'delivered', totalMiles: { $gt: 0 }, totalRate: { $gt: 0 } });
    const averageRatePerMile = loadsWithMiles.length > 0 
      ? loadsWithMiles.reduce((acc, l) => acc + (l.ratePerMile || (l.totalRate / l.totalMiles)), 0) / loadsWithMiles.length
      : 0;

    res.json({
      success: true,
      data: {
        grossRevenue,
        platformFeesNet: platformFees,
        payoutTotal,
        averageRatePerMile: Number(averageRatePerMile.toFixed(2)),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
