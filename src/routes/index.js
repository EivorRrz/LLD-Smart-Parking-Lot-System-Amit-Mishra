/**
 * Main Routes Index
 * Consolidates all route modules
 */

const express = require('express');
const router = express.Router();

// Import route modules
const parkingRoutes = require('./parkingRoutes');
const adminRoutes = require('./adminRoutes');

// Health check endpoint
router.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Smart Parking System API is running',
        timestamp: new Date().toISOString(),
        version: '1.0.0'
    });
});

// API documentation endpoint
router.get('/', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Smart Parking System API',
        version: '1.0.0',
        endpoints: {
            parking: {
                'POST /api/parking/entry': 'Vehicle entry - allocate parking spot',
                'POST /api/parking/exit': 'Vehicle exit - release spot and calculate fee',
                'GET /api/parking/availability/:lotId?': 'Get real-time parking availability',
                'GET /api/parking/vehicle/:licensePlate/status': 'Get vehicle parking status',
                'GET /api/parking/vehicle/:licensePlate/history': 'Get vehicle parking history'
            },
            admin: {
                'GET /api/admin/dashboard/:lotId?': 'Get parking lot statistics',
                'PUT /api/admin/spot/:spotId/status': 'Update parking spot status',
                'GET /api/admin/revenue': 'Get revenue report',
                'GET /api/admin/sessions/active': 'Get active parking sessions',
                'POST /api/admin/spot/:spotId/force-release': 'Force release parking spot'
            },
            utility: {
                'GET /api/health': 'API health check',
                'GET /api/': 'API documentation'
            }
        },
        documentation: 'https://github.com/your-repo/parking-system-docs'
    });
});

// Mount route modules
router.use('/parking', parkingRoutes);
router.use('/admin', adminRoutes);

// 404 handler for unmatched routes
router.use('*', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'Endpoint not found',
        availableEndpoints: '/api/ for documentation'
    });
});

module.exports = router;
