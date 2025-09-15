/**
 * Parking Controller
 * Handles vehicle entry, exit, and parking management operations
 */

const allocationService = require('../services/allocationService');
const Vehicle = require('../models/vehicle.model');
const ParkingSpot = require('../models/parkingSpot.model');
const ParkingTransaction = require('../models/parkingTransaction.model');
const Joi = require('joi');

class ParkingController {
    
    /**
     * Vehicle Entry - Allocate parking spot
     */
    async vehicleEntry(req, res) {
        try {
            // Validate input
            const entrySchema = Joi.object({
                licensePlate: Joi.string().required().trim().uppercase(),
                vehicleType: Joi.string().valid('BIKE', 'CAR', 'BUS').required(),
                owner: Joi.object({
                    name: Joi.string().required(),
                    phone: Joi.string().optional(),
                    email: Joi.string().email().optional()
                }).optional(),
                preferredLotId: Joi.string().optional()
            });

            const { error, value } = entrySchema.validate(req.body);
            if (error) {
                return res.status(400).json({
                    success: false,
                    message: 'Validation error',
                    errors: error.details.map(detail => detail.message)
                });
            }

            const { licensePlate, vehicleType, owner, preferredLotId } = value;

            // Check if vehicle already exists or create new one
            let vehicle = await Vehicle.findOne({ licensePlate });
            
            if (!vehicle) {
                vehicle = await Vehicle.create({
                    licensePlate,
                    type: vehicleType,
                    owner: owner || {}
                });
            }

            // Check if vehicle already has an active parking session
            const activeTransaction = await ParkingTransaction.findOne({
                vehicle: vehicle._id,
                status: 'IN_PROGRESS'
            });

            if (activeTransaction) {
                return res.status(400).json({
                    success: false,
                    message: 'Vehicle already has an active parking session',
                    data: { transactionId: activeTransaction._id }
                });
            }

            // Allocate parking spot
            const allocation = await allocationService.allocateSpotForVehicle(
                vehicle._id, 
                preferredLotId || 'default'
            );

            res.status(201).json({
                success: true,
                message: 'Parking spot allocated successfully',
                data: {
                    vehicle: {
                        id: vehicle._id,
                        licensePlate: vehicle.licensePlate,
                        type: vehicle.type
                    },
                    spot: {
                        id: allocation.spot._id,
                        spotId: allocation.spot.spotId,
                        floorNumber: allocation.spot.floorNumber,
                        type: allocation.spot.type,
                        position: allocation.spot.position
                    },
                    transaction: {
                        id: allocation.tx._id,
                        entryAt: allocation.tx.entryAt,
                        status: allocation.tx.status
                    }
                }
            });

        } catch (error) {
            console.error('Vehicle entry error:', error);
            
            if (error.message.includes('No available')) {
                return res.status(404).json({
                    success: false,
                    message: error.message
                });
            }

            res.status(500).json({
                success: false,
                message: 'Failed to allocate parking spot',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    /**
     * Vehicle Exit - Release parking spot and calculate fee
     */
    async vehicleExit(req, res) {
        try {
            // Validate input
            const exitSchema = Joi.object({
                licensePlate: Joi.string().required().trim().uppercase(),
                paymentMethod: Joi.string().valid('CASH', 'CARD', 'DIGITAL').optional().default('CASH')
            });

            const { error, value } = exitSchema.validate(req.body);
            if (error) {
                return res.status(400).json({
                    success: false,
                    message: 'Validation error',
                    errors: error.details.map(detail => detail.message)
                });
            }

            const { licensePlate, paymentMethod } = value;

            // Find vehicle
            const vehicle = await Vehicle.findOne({ licensePlate });
            if (!vehicle) {
                return res.status(404).json({
                    success: false,
                    message: 'Vehicle not found'
                });
            }

            // Release parking spot and calculate fee
            const completedTransaction = await allocationService.releaseSpot(vehicle._id);

            // Calculate parking duration
            const durationMs = completedTransaction.exitAt.getTime() - completedTransaction.entryAt.getTime();
            const durationHours = Math.ceil(durationMs / (1000 * 60 * 60));

            res.status(200).json({
                success: true,
                message: 'Vehicle exit processed successfully',
                data: {
                    vehicle: {
                        licensePlate: completedTransaction.vehicle.licensePlate,
                        type: completedTransaction.vehicle.type
                    },
                    spot: {
                        spotId: completedTransaction.spot.spotId,
                        floorNumber: completedTransaction.spot.floorNumber
                    },
                    parking: {
                        entryAt: completedTransaction.entryAt,
                        exitAt: completedTransaction.exitAt,
                        durationHours: durationHours
                    },
                    payment: {
                        fee: completedTransaction.fee,
                        method: paymentMethod,
                        currency: 'USD'
                    },
                    transaction: {
                        id: completedTransaction._id,
                        status: completedTransaction.status
                    }
                }
            });

        } catch (error) {
            console.error('Vehicle exit error:', error);
            
            if (error.message.includes('No active parking')) {
                return res.status(404).json({
                    success: false,
                    message: error.message
                });
            }

            res.status(500).json({
                success: false,
                message: 'Failed to process vehicle exit',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    /**
     * Get real-time parking availability
     */
    async getAvailability(req, res) {
        try {
            const { lotId } = req.params;
            const availability = await allocationService.getAvailability(lotId || 'default');

            // Calculate totals
            const totals = {
                BIKE: { total: 0, available: 0, occupied: 0 },
                CAR: { total: 0, available: 0, occupied: 0 },
                BUS: { total: 0, available: 0, occupied: 0 }
            };

            Object.keys(availability).forEach(vehicleType => {
                const stats = availability[vehicleType];
                totals[vehicleType] = {
                    total: Object.values(stats).reduce((sum, count) => sum + count, 0),
                    available: stats.AVAILABLE || 0,
                    occupied: stats.OCCUPIED || 0,
                    maintenance: stats.MAINTENANCE || 0,
                    reserved: stats.RESERVED || 0
                };
            });

            res.status(200).json({
                success: true,
                message: 'Parking availability retrieved successfully',
                data: {
                    availability,
                    summary: totals,
                    timestamp: new Date().toISOString()
                }
            });

        } catch (error) {
            console.error('Get availability error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to retrieve parking availability',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    /**
     * Get vehicle's current parking status
     */
    async getVehicleStatus(req, res) {
        try {
            const { licensePlate } = req.params;

            const vehicle = await Vehicle.findOne({ 
                licensePlate: licensePlate.toUpperCase() 
            });

            if (!vehicle) {
                return res.status(404).json({
                    success: false,
                    message: 'Vehicle not found'
                });
            }

            // Find active transaction
            const activeTransaction = await ParkingTransaction.findOne({
                vehicle: vehicle._id,
                status: 'IN_PROGRESS'
            }).populate('spot');

            if (!activeTransaction) {
                return res.status(200).json({
                    success: true,
                    message: 'Vehicle has no active parking session',
                    data: {
                        vehicle: {
                            licensePlate: vehicle.licensePlate,
                            type: vehicle.type
                        },
                        status: 'NOT_PARKED'
                    }
                });
            }

            // Calculate current fee
            const currentFee = allocationService.calculateParkingFee(
                activeTransaction.entryAt,
                new Date(),
                vehicle.type
            );

            const durationMs = new Date().getTime() - activeTransaction.entryAt.getTime();
            const durationHours = Math.ceil(durationMs / (1000 * 60 * 60));

            res.status(200).json({
                success: true,
                message: 'Vehicle status retrieved successfully',
                data: {
                    vehicle: {
                        licensePlate: vehicle.licensePlate,
                        type: vehicle.type
                    },
                    status: 'PARKED',
                    spot: {
                        spotId: activeTransaction.spot.spotId,
                        floorNumber: activeTransaction.spot.floorNumber,
                        position: activeTransaction.spot.position
                    },
                    parking: {
                        entryAt: activeTransaction.entryAt,
                        currentDurationHours: durationHours,
                        currentFee: currentFee
                    },
                    transaction: {
                        id: activeTransaction._id
                    }
                }
            });

        } catch (error) {
            console.error('Get vehicle status error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to retrieve vehicle status',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    /**
     * Get parking history for a vehicle
     */
    async getVehicleHistory(req, res) {
        try {
            const { licensePlate } = req.params;
            const { page = 1, limit = 10 } = req.query;

            const vehicle = await Vehicle.findOne({ 
                licensePlate: licensePlate.toUpperCase() 
            });

            if (!vehicle) {
                return res.status(404).json({
                    success: false,
                    message: 'Vehicle not found'
                });
            }

            const skip = (parseInt(page) - 1) * parseInt(limit);

            const transactions = await ParkingTransaction.find({
                vehicle: vehicle._id
            })
            .populate('spot', 'spotId floorNumber position')
            .sort({ entryAt: -1 })
            .skip(skip)
            .limit(parseInt(limit));

            const total = await ParkingTransaction.countDocuments({
                vehicle: vehicle._id
            });

            const history = transactions.map(tx => ({
                id: tx._id,
                spot: {
                    spotId: tx.spot.spotId,
                    floorNumber: tx.spot.floorNumber
                },
                entryAt: tx.entryAt,
                exitAt: tx.exitAt,
                fee: tx.fee,
                status: tx.status,
                duration: tx.exitAt ? 
                    Math.ceil((tx.exitAt.getTime() - tx.entryAt.getTime()) / (1000 * 60 * 60)) : 
                    null
            }));

            res.status(200).json({
                success: true,
                message: 'Vehicle history retrieved successfully',
                data: {
                    vehicle: {
                        licensePlate: vehicle.licensePlate,
                        type: vehicle.type
                    },
                    history,
                    pagination: {
                        currentPage: parseInt(page),
                        totalPages: Math.ceil(total / parseInt(limit)),
                        totalRecords: total,
                        hasNext: skip + transactions.length < total,
                        hasPrev: parseInt(page) > 1
                    }
                }
            });

        } catch (error) {
            console.error('Get vehicle history error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to retrieve vehicle history',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }
}

module.exports = new ParkingController();
