/**
 * Database Seeding Script
 * Populates the database with initial parking lot, floors, and spots
 */

const ParkingLot = require('../models/parkingLot.model');
const ParkingSpot = require('../models/parkingSpot.model');
const Vehicle = require('../models/vehicle.model');
const dbConnection = require('./connection');

class DatabaseSeeder {
    constructor() {
        this.sampleData = this.generateSampleData();
    }

    generateSampleData() {
        return {
            parkingLot: {
                name: "Smart City Parking Complex",
                location: {
                    address: "123 Downtown Plaza",
                    city: "Smart City",
                    coordinates: {
                        latitude: 40.7128,
                        longitude: -74.0060
                    },
                    ZipCode: 10001
                },
                configurations: {
                    operatingHours: {
                        open: "06:00",
                        close: "22:00",
                        timeZone: "America/New_York"
                    },
                    pricing: {
                        strategy: "hourly",
                        rates: {
                            BIKE: 10,
                            CAR: 20,
                            BUS: 40
                        }
                    }
                }
            },
            floors: [
                { floorNumber: 1, totalSpots: { BIKE: 50, CAR: 100, BUS: 10 } },
                { floorNumber: 2, totalSpots: { BIKE: 60, CAR: 120, BUS: 8 } },
                { floorNumber: 3, totalSpots: { BIKE: 40, CAR: 80, BUS: 5 } }
            ],
            sampleVehicles: [
                { licensePlate: "ABC123", type: "CAR", owner: { name: "John Doe", phone: "+1234567890", email: "john@example.com" } },
                { licensePlate: "BIKE001", type: "BIKE", owner: { name: "Jane Smith", phone: "+1234567891", email: "jane@example.com" } },
                { licensePlate: "BUS999", type: "BUS", owner: { name: "Metro Transit", phone: "+1234567892", email: "transit@metro.com" } }
            ]
        };
    }

    async createParkingSpots(floorNumber, spotCounts) {
        const spots = [];
        let spotCounter = 1;

        // Create BIKE spots
        for (let i = 0; i < spotCounts.BIKE; i++) {
            spots.push({
                spotId: `F${floorNumber}-B${String(spotCounter).padStart(3, '0')}`,
                type: 'BIKE',
                status: 'AVAILABLE',
                floorNumber: floorNumber,
                position: {
                    section: 'BIKE',
                    x: i % 10,
                    y: Math.floor(i / 10)
                }
            });
            spotCounter++;
        }

        // Create CAR spots
        spotCounter = 1;
        for (let i = 0; i < spotCounts.CAR; i++) {
            spots.push({
                spotId: `F${floorNumber}-C${String(spotCounter).padStart(3, '0')}`,
                type: 'CAR',
                status: 'AVAILABLE',
                floorNumber: floorNumber,
                position: {
                    section: 'CAR',
                    x: i % 20,
                    y: Math.floor(i / 20)
                }
            });
            spotCounter++;
        }

        // Create BUS spots
        spotCounter = 1;
        for (let i = 0; i < spotCounts.BUS; i++) {
            spots.push({
                spotId: `F${floorNumber}-BUS${String(spotCounter).padStart(2, '0')}`,
                type: 'BUS',
                status: 'AVAILABLE',
                floorNumber: floorNumber,
                position: {
                    section: 'BUS',
                    x: i % 5,
                    y: Math.floor(i / 5)
                }
            });
            spotCounter++;
        }

        return spots;
    }

    async seed() {
        try {
            console.log('Starting database seeding...');

            // Clear existing data
            await this.clearDatabase();

            // Create parking lot
            const parkingLot = await ParkingLot.create(this.sampleData.parkingLot);
            console.log(`Created parking lot: ${parkingLot.name}`);

            // Create parking spots for each floor
            let totalSpots = 0;
            for (const floor of this.sampleData.floors) {
                const spots = await this.createParkingSpots(floor.floorNumber, floor.totalSpots);
                await ParkingSpot.insertMany(spots);
                totalSpots += spots.length;
                console.log(`Created ${spots.length} spots for floor ${floor.floorNumber}`);
            }

            // Create sample vehicles
            await Vehicle.insertMany(this.sampleData.sampleVehicles);
            console.log(`Created ${this.sampleData.sampleVehicles.length} sample vehicles`);

            console.log(`✅ Database seeding completed successfully!`);
            console.log(`📊 Total spots created: ${totalSpots}`);
            console.log(`🏢 Parking lot: ${parkingLot.name}`);

            return {
                parkingLot,
                totalSpots,
                vehicleCount: this.sampleData.sampleVehicles.length
            };

        } catch (error) {
            console.error('❌ Database seeding failed:', error);
            throw error;
        }
    }

    async clearDatabase() {
        try {
            await ParkingLot.deleteMany({});
            await ParkingSpot.deleteMany({});
            await Vehicle.deleteMany({});
            console.log('🧹 Cleared existing data');
        } catch (error) {
            console.error('Error clearing database:', error);
            throw error;
        }
    }

    async getSeededData() {
        try {
            const parkingLots = await ParkingLot.find({});
            const spots = await ParkingSpot.aggregate([
                {
                    $group: {
                        _id: { floor: '$floorNumber', type: '$type', status: '$status' },
                        count: { $sum: 1 }
                    }
                }
            ]);
            const vehicles = await Vehicle.find({});

            return {
                parkingLots: parkingLots.length,
                spotsBreakdown: spots,
                vehicles: vehicles.length
            };
        } catch (error) {
            console.error('Error getting seeded data:', error);
            throw error;
        }
    }
}

// Export seeder instance
const seeder = new DatabaseSeeder();

// CLI execution support
if (require.main === module) {
    (async () => {
        try {
            await dbConnection.connect();
            await seeder.seed();
            await dbConnection.disconnect();
        } catch (error) {
            console.error('Seeding script failed:', error);
            process.exit(1);
        }
    })();
}

module.exports = seeder;
