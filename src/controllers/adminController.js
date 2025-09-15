/**
 * Admin Controller
 * Handles administrative operations for parking lot management
 */

const ParkingLot = require('../models/parkingLot.model');
const ParkingSpot = require('../models/parkingSpot.model');
const ParkingTransaction = require('../models/parkingTransaction.model');
const Vehicle = require('../models/vehicle.model');
const redisLock = require('../services/redisLock');
const Joi = require('joi');

class AdminController {

    /**
     * Get comprehensive parking lot statistics
     */
    async getDashboardStats(req, res) {
        try {
            const { lotId } = req.params;

            // Get today's date range
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);

            // Parallel queries for better performance
            const [
                totalSpots,
                occupiedSpots,
                todayTransactions,
                todayRevenue,
                vehicleTypeStats,
                floorStats,
                recentTransactions
            ] = await Promise.all([
                ParkingSpot.countDocuments({}),
                ParkingSpot.countDocuments({ status: 'OCCUPIED' }),
                ParkingTransaction.countDocuments({
                    entryAt: { $gte: today, $lt: tomorrow }
                }),
                ParkingTransaction.aggregate([
                    {
                        $match: {
                            entryAt: { $gte: today, $lt: tomorrow },
                            status: 'COMPLETED'
                        }
                    },
                    {
                        $group: {
                            _id: null,
                            totalRevenue: { $sum: '$fee' },
                            avgFee: { $avg: '$fee' }
                        }
                    }
                ]),
                ParkingSpot.aggregate([
                    {
                        $group: {
                            _id: { type: '$type', status: '$status' },
                            count: { $sum: 1 }
                        }
                    }
                ]),
                ParkingSpot.aggregate([
                    {
                        $group: {
                            _id: { floor: '$floorNumber', status: '$status' },
                            count: { $sum: 1 }
                        }
                    }
                ]),
                ParkingTransaction.find({})
                    .populate('vehicle', 'licensePlate type')
                    .populate('spot', 'spotId floorNumber')
                    .sort({ entryAt: -1 })
                    .limit(10)
            ]);

            // Format vehicle type statistics
            const vehicleStats = {
                BIKE: { total: 0, occupied: 0, available: 0 },
                CAR: { total: 0, occupied: 0, available: 0 },
                BUS: { total: 0, occupied: 0, available: 0 }
            };

            vehicleTypeStats.forEach(stat => {
                if (vehicleStats[stat._id.type]) {
                    vehicleStats[stat._id.type][stat._id.status.toLowerCase()] = stat.count;
                    vehicleStats[stat._id.type].total += stat.count;
                }
            });

            // Format floor statistics
            const floors = {};
            floorStats.forEach(stat => {
                if (!floors[stat._id.floor]) {
                    floors[stat._id.floor] = { total: 0, occupied: 0, available: 0 };
                }
                floors[stat._id.floor][stat._id.status.toLowerCase()] = stat.count;
                floors[stat._id.floor].total += stat.count;
            });

            // Calculate occupancy rate
            const occupancyRate = totalSpots > 0 ? ((occupiedSpots / totalSpots) * 100).toFixed(2) : 0;

            res.status(200).json({
                success: true,
                message: 'Dashboard statistics retrieved successfully',
                data: {
                    overview: {
                        totalSpots,
                        occupiedSpots,
                        availableSpots: totalSpots - occupiedSpots,
                        occupancyRate: parseFloat(occupancyRate),
                        todayTransactions,
                        todayRevenue: todayRevenue[0]?.totalRevenue || 0,
                        avgFeeToday: todayRevenue[0]?.avgFee || 0
                    },
                    vehicleTypes: vehicleStats,
                    floors: floors,
                    recentActivity: recentTransactions.map(tx => ({
                        id: tx._id,
                        vehicle: tx.vehicle?.licensePlate || 'Unknown',
                        vehicleType: tx.vehicle?.type || 'Unknown',
                        spot: tx.spot?.spotId || 'Unknown',
                        floor: tx.spot?.floorNumber || 'Unknown',
                        entryAt: tx.entryAt,
                        exitAt: tx.exitAt,
                        fee: tx.fee,
                        status: tx.status
                    })),
                    timestamp: new Date().toISOString()
                }
            });

        } catch (error) {
            console.error('Dashboard stats error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to retrieve dashboard statistics',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    /**
     * Update parking spot status (maintenance, reserved, etc.)
     */
    async updateSpotStatus(req, res) {
        try {
            const { spotId } = req.params;
            
            const updateSchema = Joi.object({
                status: Joi.string().valid('AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'RESERVED').required(),
                reason: Joi.string().optional(),
                estimatedAvailableAt: Joi.date().optional()
            });

            const { error, value } = updateSchema.validate(req.body);
            if (error) {
                return res.status(400).json({
                    success: false,
                    message: 'Validation error',
                    errors: error.details.map(detail => detail.message)
                });
            }

            const { status, reason, estimatedAvailableAt } = value;

            const spot = await ParkingSpot.findOne({ spotId });
            if (!spot) {
                return res.status(404).json({
                    success: false,
                    message: 'Parking spot not found'
                });
            }

            // Check if spot is currently occupied
            if (spot.status === 'OCCUPIED' && status !== 'OCCUPIED') {
                const activeTransaction = await ParkingTransaction.findOne({
                    spot: spot._id,
                    status: 'IN_PROGRESS'
                });

                if (activeTransaction) {
                    return res.status(400).json({
                        success: false,
                        message: 'Cannot change status of occupied spot with active transaction'
                    });
                }
            }

            // Update spot status
            const updatedSpot = await ParkingSpot.findByIdAndUpdate(
                spot._id,
                {
                    status,
                    ...(status !== 'OCCUPIED' && { assignedVehicle: null, occupiedAt: null })
                },
                { new: true }
            );

            // Log the status change
            console.log(`Spot ${spotId} status changed to ${status}${reason ? ` (${reason})` : ''}`);

            // Clear relevant cache
            await redisLock.del(`availability:floor:${spot.floorNumber}`);
            await redisLock.del('availability:lot:default');

            res.status(200).json({
                success: true,
                message: 'Parking spot status updated successfully',
                data: {
                    spot: {
                        id: updatedSpot._id,
                        spotId: updatedSpot.spotId,
                        type: updatedSpot.type,
                        status: updatedSpot.status,
                        floorNumber: updatedSpot.floorNumber,
                        position: updatedSpot.position
                    },
                    change: {
                        previousStatus: spot.status,
                        newStatus: status,
                        reason,
                        estimatedAvailableAt,
                        changedAt: new Date().toISOString()
                    }
                }
            });

        } catch (error) {
            console.error('Update spot status error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to update parking spot status',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    /**
     * Get detailed revenue report
     */
    async getRevenueReport(req, res) {
        try {
            const { startDate, endDate, groupBy = 'day' } = req.query;

            const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
            const end = endDate ? new Date(endDate) : new Date();

            let groupByFormat;
            switch (groupBy) {
                case 'hour':
                    groupByFormat = { $dateToString: { format: "%Y-%m-%d %H:00", date: "$entryAt" } };
                    break;
                case 'day':
                    groupByFormat = { $dateToString: { format: "%Y-%m-%d", date: "$entryAt" } };
                    break;
                case 'month':
                    groupByFormat = { $dateToString: { format: "%Y-%m", date: "$entryAt" } };
                    break;
                default:
                    groupByFormat = { $dateToString: { format: "%Y-%m-%d", date: "$entryAt" } };
            }

            const revenueData = await ParkingTransaction.aggregate([
                {
                    $match: {
                        entryAt: { $gte: start, $lte: end },
                        status: 'COMPLETED'
                    }
                },
                {
                    $lookup: {
                        from: 'vehicles',
                        localField: 'vehicle',
                        foreignField: '_id',
                        as: 'vehicleInfo'
                    }
                },
                {
                    $unwind: '$vehicleInfo'
                },
                {
                    $group: {
                        _id: {
                            period: groupByFormat,
                            vehicleType: '$vehicleInfo.type'
                        },
                        totalRevenue: { $sum: '$fee' },
                        transactionCount: { $sum: 1 },
                        avgFee: { $avg: '$fee' }
                    }
                },
                {
                    $sort: { '_id.period': 1 }
                }
            ]);

            // Format the data for easier consumption
            const formattedData = {};
            revenueData.forEach(item => {
                const period = item._id.period;
                if (!formattedData[period]) {
                    formattedData[period] = {
                        period,
                        totalRevenue: 0,
                        totalTransactions: 0,
                        vehicleTypes: {}
                    };
                }

                formattedData[period].totalRevenue += item.totalRevenue;
                formattedData[period].totalTransactions += item.transactionCount;
                formattedData[period].vehicleTypes[item._id.vehicleType] = {
                    revenue: item.totalRevenue,
                    transactions: item.transactionCount,
                    avgFee: item.avgFee
                };
            });

            // Calculate totals
            const totals = Object.values(formattedData).reduce((acc, period) => ({
                totalRevenue: acc.totalRevenue + period.totalRevenue,
                totalTransactions: acc.totalTransactions + period.totalTransactions
            }), { totalRevenue: 0, totalTransactions: 0 });

            res.status(200).json({
                success: true,
                message: 'Revenue report generated successfully',
                data: {
                    summary: {
                        ...totals,
                        averageDailyRevenue: totals.totalRevenue / Object.keys(formattedData).length || 0,
                        period: {
                            start: start.toISOString(),
                            end: end.toISOString(),
                            groupBy
                        }
                    },
                    breakdown: Object.values(formattedData)
                }
            });

        } catch (error) {
            console.error('Revenue report error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to generate revenue report',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    /**
     * Get active parking sessions
     */
    async getActiveSessions(req, res) {
        try {
            const { page = 1, limit = 20, floor, vehicleType } = req.query;

            const skip = (parseInt(page) - 1) * parseInt(limit);
            const query = { status: 'IN_PROGRESS' };

            // Build aggregation pipeline
            const pipeline = [
                { $match: query },
                {
                    $lookup: {
                        from: 'vehicles',
                        localField: 'vehicle',
                        foreignField: '_id',
                        as: 'vehicleInfo'
                    }
                },
                {
                    $lookup: {
                        from: 'parkingspots',
                        localField: 'spot',
                        foreignField: '_id',
                        as: 'spotInfo'
                    }
                },
                { $unwind: '$vehicleInfo' },
                { $unwind: '$spotInfo' }
            ];

            // Add filters
            if (floor) {
                pipeline.push({ $match: { 'spotInfo.floorNumber': parseInt(floor) } });
            }
            if (vehicleType) {
                pipeline.push({ $match: { 'vehicleInfo.type': vehicleType } });
            }

            // Add sorting and pagination
            pipeline.push(
                { $sort: { entryAt: -1 } },
                { $skip: skip },
                { $limit: parseInt(limit) }
            );

            const activeSessions = await ParkingTransaction.aggregate(pipeline);

            // Get total count for pagination
            const totalPipeline = [...pipeline.slice(0, -3)]; // Remove sort, skip, limit
            totalPipeline.push({ $count: 'total' });
            const totalResult = await ParkingTransaction.aggregate(totalPipeline);
            const total = totalResult[0]?.total || 0;

            // Format response
            const sessions = activeSessions.map(session => {
                const durationMs = new Date().getTime() - session.entryAt.getTime();
                const durationHours = Math.ceil(durationMs / (1000 * 60 * 60));
                const currentFee = require('../services/allocationService').calculateParkingFee(
                    session.entryAt,
                    new Date(),
                    session.vehicleInfo.type
                );

                return {
                    transactionId: session._id,
                    vehicle: {
                        licensePlate: session.vehicleInfo.licensePlate,
                        type: session.vehicleInfo.type
                    },
                    spot: {
                        spotId: session.spotInfo.spotId,
                        floorNumber: session.spotInfo.floorNumber,
                        position: session.spotInfo.position
                    },
                    entryAt: session.entryAt,
                    durationHours,
                    currentFee: currentFee
                };
            });

            res.status(200).json({
                success: true,
                message: 'Active parking sessions retrieved successfully',
                data: {
                    sessions,
                    pagination: {
                        currentPage: parseInt(page),
                        totalPages: Math.ceil(total / parseInt(limit)),
                        totalRecords: total,
                        hasNext: skip + sessions.length < total,
                        hasPrev: parseInt(page) > 1
                    },
                    filters: {
                        floor: floor || 'all',
                        vehicleType: vehicleType || 'all'
                    }
                }
            });

        } catch (error) {
            console.error('Get active sessions error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to retrieve active parking sessions',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }

    /**
     * Force release a parking spot (emergency)
     */
    async forceReleaseSpot(req, res) {
        try {
            const { spotId } = req.params;
            const { reason, adminNote } = req.body;

            const spot = await ParkingSpot.findOne({ spotId });
            if (!spot) {
                return res.status(404).json({
                    success: false,
                    message: 'Parking spot not found'
                });
            }

            if (spot.status !== 'OCCUPIED') {
                return res.status(400).json({
                    success: false,
                    message: 'Spot is not currently occupied'
                });
            }

            // Find and cancel active transaction
            const activeTransaction = await ParkingTransaction.findOneAndUpdate(
                {
                    spot: spot._id,
                    status: 'IN_PROGRESS'
                },
                {
                    $set: {
                        status: 'CANCELLED',
                        exitAt: new Date(),
                        fee: 0 // No fee for forced release
                    }
                },
                { new: true }
            ).populate('vehicle');

            if (!activeTransaction) {
                return res.status(404).json({
                    success: false,
                    message: 'No active transaction found for this spot'
                });
            }

            // Update spot status
            await ParkingSpot.findByIdAndUpdate(spot._id, {
                $set: {
                    status: 'AVAILABLE',
                    assignedVehicle: null,
                    occupiedAt: null
                }
            });

            // Clear cache
            await redisLock.del(`allocation:${activeTransaction.vehicle._id}`);
            await redisLock.del(`availability:floor:${spot.floorNumber}`);

            // Log the forced release
            console.log(`ADMIN: Forced release of spot ${spotId} - Reason: ${reason} - Note: ${adminNote}`);

            res.status(200).json({
                success: true,
                message: 'Parking spot force released successfully',
                data: {
                    spot: {
                        spotId: spot.spotId,
                        floorNumber: spot.floorNumber,
                        status: 'AVAILABLE'
                    },
                    vehicle: {
                        licensePlate: activeTransaction.vehicle.licensePlate,
                        type: activeTransaction.vehicle.type
                    },
                    transaction: {
                        id: activeTransaction._id,
                        status: 'CANCELLED',
                        entryAt: activeTransaction.entryAt,
                        exitAt: activeTransaction.exitAt
                    },
                    admin: {
                        reason,
                        note: adminNote,
                        releasedAt: new Date().toISOString()
                    }
                }
            });

        } catch (error) {
            console.error('Force release spot error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to force release parking spot',
                error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    }
}

module.exports = new AdminController();
