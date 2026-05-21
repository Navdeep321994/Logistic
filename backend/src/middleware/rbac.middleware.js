const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required roles: [${roles.join(', ')}]. Your role: ${req.user.role}`,
      });
    }
    next();
  };
};

// Shorthand role guards
const isAdmin        = authorize('admin');
const isBroker       = authorize('broker', 'admin');
const isDealer       = authorize('dealer', 'admin');
const isDriver       = authorize('driver', 'admin');
const isDispatcher   = authorize('dispatcher', 'admin');
const isBrokerOrDealer = authorize('broker', 'dealer', 'admin');
const isCarrier      = authorize('broker', 'driver', 'dispatcher', 'admin');
const isApproved     = (req, res, next) => {
  if (req.user.status !== 'approved' && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Account pending approval.' });
  }
  next();
};

module.exports = { authorize, isAdmin, isBroker, isDealer, isDriver, isDispatcher,
                   isBrokerOrDealer, isCarrier, isApproved };
