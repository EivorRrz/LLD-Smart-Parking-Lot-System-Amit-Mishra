/**
 * Parking System Tests
 * Comprehensive tests for parking operations
 */

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../app');
const Vehicle = require('../models/vehicle.model');
const ParkingSpot = require('../models/parkingSpot.model');
const ParkingTransaction = require('../models/parkingTransaction.model');
const dbConnection = require('../db/connection');
const seeder = require('../db/seed');

describe('Parking System API', () => {
    let testVehicle;
    let testSpot;
    
    beforeAll(async () => {
        // Connect to test database
        process.env.NODE_ENV = 'test';
        process.env.MONGODB_URI = 'mongodb://localhost:27017/parking_test';
        
        await dbConnection.connect();
        
        // Clear test database and seed with test data
        await Vehicle.deleteMany({});
        await ParkingSpot.deleteMany({});
        await ParkingTransaction.deleteMany({});
        
        // Create test data
        testSpot = await ParkingSpot.create({
            spotId: 'F1-C001',
            type: 'CAR',
            status: 'AVAILABLE',
            floorNumber: 1,
            position: { section: 'CAR', x: 0, y: 0 }
        });
        
        testVehicle = await Vehicle.create({
            licensePlate: 'TEST123',
            type: 'CAR',
            owner: {
                name: 'Test Driver',
                phone: '+1234567890',
                email: 'test@example.com'
            }
        });
    });
    
    afterAll(async () => {
        // Clean up test database
        await Vehicle.deleteMany({});
        await ParkingSpot.deleteMany({});
        await ParkingTransaction.deleteMany({});
        await dbConnection.disconnect();
    });
    
    beforeEach(async () => {
        // Reset test data before each test
        await ParkingTransaction.deleteMany({});
        await ParkingSpot.findByIdAndUpdate(testSpot._id, {
            status: 'AVAILABLE',
            assignedVehicle: null,
            occupiedAt: null
        });
    });

    describe('POST /api/parking/entry', () => {
        it('should allocate a parking spot for a new vehicle', async () => {
            const vehicleData = {
                licensePlate: 'NEW123',
                vehicleType: 'CAR',
                owner: {
                    name: 'New Driver',
                    phone: '+1234567891',
                    email: 'new@example.com'
                }
            };

            const response = await request(app)
                .post('/api/parking/entry')
                .send(vehicleData)
                .expect(201);

            expect(response.body.success).toBe(true);
            expect(response.body.data.vehicle.licensePlate).toBe('NEW123');
            expect(response.body.data.spot.type).toBe('CAR');
            expect(response.body.data.transaction.status).toBe('IN_PROGRESS');
        });

        it('should allocate a spot for an existing vehicle', async () => {
            const vehicleData = {
                licensePlate: 'TEST123',
                vehicleType: 'CAR'
            };

            const response = await request(app)
                .post('/api/parking/entry')
                .send(vehicleData)
                .expect(201);

            expect(response.body.success).toBe(true);
            expect(response.body.data.vehicle.licensePlate).toBe('TEST123');
        });

        it('should reject invalid vehicle types', async () => {
            const vehicleData = {
                licensePlate: 'INVALID123',
                vehicleType: 'TRUCK'
            };

            const response = await request(app)
                .post('/api/parking/entry')
                .send(vehicleData)
                .expect(400);

            expect(response.body.success).toBe(false);
            expect(response.body.message).toContain('Validation error');
        });

        it('should reject if vehicle already has active session', async () => {
            // First entry
            await request(app)
                .post('/api/parking/entry')
                .send({ licensePlate: 'TEST123', vehicleType: 'CAR' })
                .expect(201);

            // Second entry should fail
            const response = await request(app)
                .post('/api/parking/entry')
                .send({ licensePlate: 'TEST123', vehicleType: 'CAR' })
                .expect(400);

            expect(response.body.success).toBe(false);
            expect(response.body.message).toContain('already has an active parking session');
        });
    });

    describe('POST /api/parking/exit', () => {
        beforeEach(async () => {
            // Create an active parking session
            await request(app)
                .post('/api/parking/entry')
                .send({ licensePlate: 'TEST123', vehicleType: 'CAR' });
        });

        it('should process vehicle exit and calculate fee', async () => {
            const response = await request(app)
                .post('/api/parking/exit')
                .send({ licensePlate: 'TEST123' })
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data.vehicle.licensePlate).toBe('TEST123');
            expect(response.body.data.payment.fee).toBeGreaterThan(0);
            expect(response.body.data.transaction.status).toBe('COMPLETED');
        });

        it('should reject exit for non-existent vehicle', async () => {
            const response = await request(app)
                .post('/api/parking/exit')
                .send({ licensePlate: 'NONEXISTENT' })
                .expect(404);

            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe('Vehicle not found');
        });

        it('should reject exit for vehicle without active session', async () => {
            // First exit the vehicle
            await request(app)
                .post('/api/parking/exit')
                .send({ licensePlate: 'TEST123' });

            // Second exit should fail
            const response = await request(app)
                .post('/api/parking/exit')
                .send({ licensePlate: 'TEST123' })
                .expect(404);

            expect(response.body.success).toBe(false);
            expect(response.body.message).toContain('No active parking');
        });
    });

    describe('GET /api/parking/availability', () => {
        it('should return parking availability statistics', async () => {
            const response = await request(app)
                .get('/api/parking/availability')
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data.availability).toBeDefined();
            expect(response.body.data.summary).toBeDefined();
            expect(response.body.data.availability.CAR).toBeDefined();
            expect(response.body.data.availability.BIKE).toBeDefined();
            expect(response.body.data.availability.BUS).toBeDefined();
        });
    });

    describe('GET /api/parking/vehicle/:licensePlate/status', () => {
        it('should return vehicle status when not parked', async () => {
            const response = await request(app)
                .get('/api/parking/vehicle/TEST123/status')
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data.status).toBe('NOT_PARKED');
        });

        it('should return vehicle status when parked', async () => {
            // Park the vehicle
            await request(app)
                .post('/api/parking/entry')
                .send({ licensePlate: 'TEST123', vehicleType: 'CAR' });

            const response = await request(app)
                .get('/api/parking/vehicle/TEST123/status')
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data.status).toBe('PARKED');
            expect(response.body.data.spot).toBeDefined();
            expect(response.body.data.parking.currentFee).toBeGreaterThan(0);
        });

        it('should return 404 for non-existent vehicle', async () => {
            const response = await request(app)
                .get('/api/parking/vehicle/NONEXISTENT/status')
                .expect(404);

            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe('Vehicle not found');
        });
    });

    describe('GET /api/parking/vehicle/:licensePlate/history', () => {
        it('should return empty history for vehicle with no transactions', async () => {
            const response = await request(app)
                .get('/api/parking/vehicle/TEST123/history')
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data.history).toEqual([]);
            expect(response.body.data.pagination.totalRecords).toBe(0);
        });

        it('should return parking history with pagination', async () => {
            // Create a completed transaction
            await request(app)
                .post('/api/parking/entry')
                .send({ licensePlate: 'TEST123', vehicleType: 'CAR' });
            
            await request(app)
                .post('/api/parking/exit')
                .send({ licensePlate: 'TEST123' });

            const response = await request(app)
                .get('/api/parking/vehicle/TEST123/history?page=1&limit=10')
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data.history.length).toBe(1);
            expect(response.body.data.history[0].status).toBe('COMPLETED');
            expect(response.body.data.pagination.totalRecords).toBe(1);
        });
    });
});

describe('Admin API', () => {
    beforeAll(async () => {
        await dbConnection.connect();
    });

    afterAll(async () => {
        await dbConnection.disconnect();
    });

    describe('GET /api/admin/dashboard', () => {
        it('should return dashboard statistics', async () => {
            const response = await request(app)
                .get('/api/admin/dashboard')
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data.overview).toBeDefined();
            expect(response.body.data.vehicleTypes).toBeDefined();
            expect(response.body.data.recentActivity).toBeDefined();
        });
    });

    describe('PUT /api/admin/spot/:spotId/status', () => {
        it('should update parking spot status', async () => {
            const response = await request(app)
                .put('/api/admin/spot/F1-C001/status')
                .send({
                    status: 'MAINTENANCE',
                    reason: 'Routine maintenance'
                })
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data.spot.status).toBe('MAINTENANCE');
            expect(response.body.data.change.reason).toBe('Routine maintenance');
        });

        it('should reject invalid spot status', async () => {
            const response = await request(app)
                .put('/api/admin/spot/F1-C001/status')
                .send({
                    status: 'INVALID_STATUS'
                })
                .expect(400);

            expect(response.body.success).toBe(false);
            expect(response.body.message).toContain('Validation error');
        });
    });

    describe('GET /api/admin/revenue', () => {
        it('should return revenue report', async () => {
            const response = await request(app)
                .get('/api/admin/revenue?groupBy=day')
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data.summary).toBeDefined();
            expect(response.body.data.breakdown).toBeDefined();
        });
    });

    describe('GET /api/admin/sessions/active', () => {
        it('should return active parking sessions', async () => {
            const response = await request(app)
                .get('/api/admin/sessions/active')
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data.sessions).toBeDefined();
            expect(response.body.data.pagination).toBeDefined();
        });
    });
});

describe('API Health and General', () => {
    it('should return health status', async () => {
        const response = await request(app)
            .get('/health')
            .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.message).toContain('Smart Parking System is running');
        expect(response.body.services).toBeDefined();
    });

    it('should return API documentation', async () => {
        const response = await request(app)
            .get('/api/')
            .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.endpoints).toBeDefined();
        expect(response.body.endpoints.parking).toBeDefined();
        expect(response.body.endpoints.admin).toBeDefined();
    });

    it('should handle 404 for unknown routes', async () => {
        const response = await request(app)
            .get('/api/unknown')
            .expect(404);

        expect(response.body.success).toBe(false);
        expect(response.body.message).toContain('not found');
    });
});
