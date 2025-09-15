/**
 * Admin Routes
 * API endpoints for administrative operations
 */

const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');

/**
 * @route   GET /api/admin/dashboard/:lotId?
 * @desc    Get comprehensive parking lot statistics
 * @access  Admin
 */
router.get('/dashboard/:lotId?', adminController.getDashboardStats);

/**
 * @route   PUT /api/admin/spot/:spotId/status
 * @desc    Update parking spot status (maintenance, reserved, etc.)
 * @access  Admin
 */
router.put('/spot/:spotId/status', adminController.updateSpotStatus);

/**
 * @route   GET /api/admin/revenue
 * @desc    Get detailed revenue report
 * @access  Admin
 */
router.get('/revenue', adminController.getRevenueReport);

/**
 * @route   GET /api/admin/sessions/active
 * @desc    Get active parking sessions
 * @access  Admin
 */
router.get('/sessions/active', adminController.getActiveSessions);

/**
 * @route   POST /api/admin/spot/:spotId/force-release
 * @desc    Force release a parking spot (emergency)
 * @access  Admin
 */
router.post('/spot/:spotId/force-release', adminController.forceReleaseSpot);

module.exports = router;
