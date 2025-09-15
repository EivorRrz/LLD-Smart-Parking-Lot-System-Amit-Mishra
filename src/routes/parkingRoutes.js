/**
 * Parking Routes
 * API endpoints for parking operations
 */

const express = require('express');
const router = express.Router();
const parkingController = require('../controllers/parkingController');
const { validateRequest } = require('../utils/validation');

/**
 * @route   POST /api/parking/entry
 * @desc    Vehicle entry - allocate parking spot
 * @access  Public
 */
router.post('/entry', parkingController.vehicleEntry);

/**
 * @route   POST /api/parking/exit
 * @desc    Vehicle exit - release spot and calculate fee
 * @access  Public
 */
router.post('/exit', parkingController.vehicleExit);

/**
 * @route   GET /api/parking/availability/:lotId?
 * @desc    Get real-time parking availability
 * @access  Public
 */
router.get('/availability/:lotId?', parkingController.getAvailability);

/**
 * @route   GET /api/parking/vehicle/:licensePlate/status
 * @desc    Get vehicle's current parking status
 * @access  Public
 */
router.get('/vehicle/:licensePlate/status', parkingController.getVehicleStatus);

/**
 * @route   GET /api/parking/vehicle/:licensePlate/history
 * @desc    Get parking history for a vehicle
 * @access  Public
 */
router.get('/vehicle/:licensePlate/history', parkingController.getVehicleHistory);

module.exports = router;
