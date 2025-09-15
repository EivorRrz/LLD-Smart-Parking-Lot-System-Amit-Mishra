/**
 * Services Unit Tests
 * Tests for core service modules
 */

const mongoose = require('mongoose');
const allocationService = require('../services/allocationService');
const redisLock = require('../services/redisLock');
const Vehicle = require('../models/vehicle.model');
const ParkingSpot = require('../models/parkingSpot.model');
const ParkingTransaction = require('../models/parkingTransaction.model');
const dbConnection = require('../db/connection');

describe('Allocation Service', () => {
    let testVehicle;
    let testSpot;

    beforeAll(async () => {
        process.env.NODE_ENV = 'test';
        process.env.MONGODB_URI = 'mongodb://localhost:27017/parking_test_services';
        
        await dbConnection.connect();
        
        // Clear test database
        await Vehicle.deleteMany({});
        await ParkingSpot.deleteMany({});
        await ParkingTransaction.deleteMany({});
    });

    afterAll(async () => {
        await Vehicle.deleteMany({});
        await ParkingSpot.deleteMany({});
        await ParkingTransaction.deleteMany({});
        await dbConnection.disconnect();
    });

    beforeEach(async () => {
        // Create fresh test data for each test
        testVehicle = await Vehicle.create({
            licensePlate: 'TEST001',
            type: 'CAR',
            owner: { name: 'Test User' }
        });

        testSpot = await ParkingSpot.create({
            spotId: 'F1-C001',
            type: 'CAR',
            status: 'AVAILABLE',
            floorNumber: 1,
            position: { section: 'CAR', x: 0, y: 0 }
        });

        // Clear any existing transactions
        await ParkingTransaction.deleteMany({});
    });

    afterEach(async () => {
        await Vehicle.deleteMany({});
        await ParkingSpot.deleteMany({});
        await ParkingTransaction.deleteMany({});
    });

    describe('allocateSpotForVehicle', () => {
        it('should allocate an available spot to a vehicle', async () => {
            const result = await allocationService.allocateSpotForVehicle(
                testVehicle._id,
                'default'
            );

            expect(result.spot).toBeDefined();
            expect(result.tx).toBeDefined();
            expect(result.spot.status).toBe('OCCUPIED');
            expect(result.tx.status).toBe('IN_PROGRESS');
            expect(result.spot.assignedVehicle.toString()).toBe(testVehicle._id.toString());
        });

        it('should throw error when no vehicle found', async () => {
            const nonExistentId = new mongoose.Types.ObjectId();
            
            await expect(
                allocationService.allocateSpotForVehicle(nonExistentId, 'default')
            ).rejects.toThrow('Vehicle not found');
        });

        it('should throw error when no spots available', async () => {
            // Make the only spot unavailable
            await ParkingSpot.findByIdAndUpdate(testSpot._id, {
                status: 'OCCUPIED'
            });

            await expect(
                allocationService.allocateSpotForVehicle(testVehicle._id, 'default')
            ).rejects.toThrow('No available CAR parking spots');
        });
    });

    describe('releaseSpot', () => {
        let activeTransaction;

        beforeEach(async () => {
            // Create an active parking session
            const allocation = await allocationService.allocateSpotForVehicle(
                testVehicle._id,
                'default'
            );
            activeTransaction = allocation.tx;
        });

        it('should release spot and calculate fee', async () => {
            const result = await allocationService.releaseSpot(testVehicle._id);

            expect(result.status).toBe('COMPLETED');
            expect(result.exitAt).toBeDefined();
            expect(result.fee).toBeGreaterThan(0);

            // Check that spot is now available
            const updatedSpot = await ParkingSpot.findById(testSpot._id);
            expect(updatedSpot.status).toBe('AVAILABLE');
            expect(updatedSpot.assignedVehicle).toBeNull();
        });

        it('should throw error when no active transaction', async () => {
            // Complete the transaction first
            await allocationService.releaseSpot(testVehicle._id);

            // Try to release again
            await expect(
                allocationService.releaseSpot(testVehicle._id)
            ).rejects.toThrow('No active parking transaction found');
        });
    });

    describe('calculateParkingFee', () => {
        it('should calculate fee for short duration (under 2 hours)', () => {
            const entryTime = new Date('2024-01-01T10:00:00Z');
            const exitTime = new Date('2024-01-01T11:30:00Z'); // 1.5 hours
            
            const fee = allocationService.calculateParkingFee(entryTime, exitTime, 'CAR');
            
            // Should round up to 2 hours at base rate
            expect(fee).toBe(40); // 2 hours * 20 per hour
        });

        it('should calculate fee for long duration (over 2 hours)', () => {
            const entryTime = new Date('2024-01-01T10:00:00Z');
            const exitTime = new Date('2024-01-01T14:00:00Z'); // 4 hours
            
            const fee = allocationService.calculateParkingFee(entryTime, exitTime, 'CAR');
            
            // First 2 hours at base rate + 2 hours at 150% rate
            // (2 * 20) + (2 * 20 * 1.5) = 40 + 60 = 100
            expect(fee).toBe(100);
        });

        it('should calculate different rates for different vehicle types', () => {
            const entryTime = new Date('2024-01-01T10:00:00Z');
            const exitTime = new Date('2024-01-01T11:00:00Z'); // 1 hour
            
            const bikeFee = allocationService.calculateParkingFee(entryTime, exitTime, 'BIKE');
            const carFee = allocationService.calculateParkingFee(entryTime, exitTime, 'CAR');
            const busFee = allocationService.calculateParkingFee(entryTime, exitTime, 'BUS');
            
            expect(bikeFee).toBe(10);
            expect(carFee).toBe(20);
            expect(busFee).toBe(40);
        });
    });

    describe('getAvailability', () => {
        beforeEach(async () => {
            // Create additional spots for testing
            await ParkingSpot.create([
                {
                    spotId: 'F1-B001',
                    type: 'BIKE',
                    status: 'AVAILABLE',
                    floorNumber: 1,
                    position: { section: 'BIKE', x: 0, y: 0 }
                },
                {
                    spotId: 'F1-B002',
                    type: 'BIKE',
                    status: 'OCCUPIED',
                    floorNumber: 1,
                    position: { section: 'BIKE', x: 1, y: 0 }
                },
                {
                    spotId: 'F1-BUS01',
                    type: 'BUS',
                    status: 'AVAILABLE',
                    floorNumber: 1,
                    position: { section: 'BUS', x: 0, y: 0 }
                }
            ]);
        });

        it('should return availability statistics', async () => {
            const availability = await allocationService.getAvailability('default');

            expect(availability.BIKE).toBeDefined();
            expect(availability.CAR).toBeDefined();
            expect(availability.BUS).toBeDefined();
            
            expect(availability.BIKE.AVAILABLE).toBe(1);
            expect(availability.BIKE.OCCUPIED).toBe(1);
            expect(availability.CAR.AVAILABLE).toBe(1);
            expect(availability.BUS.AVAILABLE).toBe(1);
        });
    });

    describe('findOptimalSpot', () => {
        beforeEach(async () => {
            // Create spots on different floors
            await ParkingSpot.create([
                {
                    spotId: 'F2-C001',
                    type: 'CAR',
                    status: 'AVAILABLE',
                    floorNumber: 2,
                    position: { section: 'CAR', x: 0, y: 0 }
                },
                {
                    spotId: 'F3-C001',
                    type: 'CAR',
                    status: 'AVAILABLE',
                    floorNumber: 3,
                    position: { section: 'CAR', x: 0, y: 0 }
                }
            ]);
        });

        it('should return spot on lowest available floor', async () => {
            const spot = await allocationService.findOptimalSpot('CAR');

            expect(spot).toBeDefined();
            expect(spot.floorNumber).toBe(1); // Should prefer floor 1
            expect(spot.type).toBe('CAR');
            expect(spot.status).toBe('AVAILABLE');
        });

        it('should return null if no spots available', async () => {
            const spot = await allocationService.findOptimalSpot('TRUCK');
            expect(spot).toBeNull();
        });
    });
});

describe('Redis Lock Service', () => {
    beforeAll(async () => {
        // Ensure Redis is connected for testing
        if (!redisLock.connected) {
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
    });

    describe('Basic Operations', () => {
        afterEach(async () => {
            // Clean up any test keys
            try {
                await redisLock.del('test-key');
                await redisLock.del('test-lock');
            } catch (error) {
                // Ignore cleanup errors
            }
        });

        it('should set and get values', async () => {
            const testData = { message: 'Hello Redis' };
            
            const setResult = await redisLock.set('test-key', testData, 60);
            expect(setResult).toBe(true);
            
            const getData = await redisLock.get('test-key');
            expect(getData).toEqual(testData);
        });

        it('should return null for non-existent keys', async () => {
            const result = await redisLock.get('non-existent-key');
            expect(result).toBeNull();
        });

        it('should delete keys', async () => {
            await redisLock.set('test-key', { data: 'test' });
            
            const deleteResult = await redisLock.del('test-key');
            expect(deleteResult).toBe(true);
            
            const getData = await redisLock.get('test-key');
            expect(getData).toBeNull();
        });

        it('should increment counters', async () => {
            const result1 = await redisLock.incr('test-counter', 5);
            expect(result1).toBe(5);
            
            const result2 = await redisLock.incr('test-counter', 3);
            expect(result2).toBe(8);
            
            // Cleanup
            await redisLock.del('test-counter');
        });
    });

    describe('Locking Mechanism', () => {
        afterEach(async () => {
            // Clean up any test locks
            try {
                // Force cleanup by deleting lock keys directly
                const lockKey = 'lock:test-lock';
                await redisLock.del('test-lock');
            } catch (error) {
                // Ignore cleanup errors
            }
        });

        it('should acquire and release locks', async () => {
            const lockValue = await redisLock.lock('test-lock', 5000);
            expect(lockValue).toBeDefined();
            
            const isLocked = await redisLock.isLocked('test-lock');
            expect(isLocked).toBe(true);
            
            const unlocked = await redisLock.unlock('test-lock', lockValue);
            expect(unlocked).toBe(true);
            
            const isLockedAfter = await redisLock.isLocked('test-lock');
            expect(isLockedAfter).toBe(false);
        });

        it('should prevent double locking', async () => {
            const lockValue1 = await redisLock.lock('test-lock', 1000);
            expect(lockValue1).toBeDefined();
            
            // Second lock attempt should timeout quickly
            await expect(
                redisLock.lock('test-lock', 100)
            ).rejects.toThrow('Lock timeout');
            
            // Clean up
            await redisLock.unlock('test-lock', lockValue1);
        });

        it('should handle lock expiry', async () => {
            const lockValue = await redisLock.lock('test-lock', 5000, 1); // 1 second expiry
            expect(lockValue).toBeDefined();
            
            // Wait for lock to expire
            await new Promise(resolve => setTimeout(resolve, 1100));
            
            const isLocked = await redisLock.isLocked('test-lock');
            expect(isLocked).toBe(false);
        });
    });
});
