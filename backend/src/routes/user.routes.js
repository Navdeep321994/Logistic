const express = require('express');
const router = express.Router();
const userController = require('../controllers/user.controller');
const { protect } = require('../middleware/auth.middleware');
const { isAdmin, isDriver } = require('../middleware/rbac.middleware');

router.use(protect);

// Driver duty toggle
router.put('/driver/status', isDriver, userController.updateDriverStatus);

// Admin-level user management routes
router.get('/', userController.getUsers);
router.get('/:id', userController.getUserById);
router.put('/:id', isAdmin, userController.updateUser);
router.delete('/:id', isAdmin, userController.deleteUser);

module.exports = router;
