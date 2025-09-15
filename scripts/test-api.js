#!/usr/bin/env node
/**
 * API Testing Script
 * Quick API testing utility for manual verification
 */

const axios = require('axios');

const BASE_URL = process.env.API_URL || 'http://localhost:3000';

class ApiTester {
    constructor(baseUrl = BASE_URL) {
        this.baseUrl = baseUrl;
        this.client = axios.create({
            baseURL: baseUrl,
            timeout: 10000,
            headers: {
                'Content-Type': 'application/json'
            }
        });
    }

    async testHealth() {
        console.log('🏥 Testing health endpoint...');
        try {
            const response = await this.client.get('/health');
            console.log('✅ Health check passed');
            console.log(`   Status: ${response.data.message}`);
            console.log(`   Database: ${response.data.services.database ? '✅' : '❌'}`);
            console.log(`   Redis: ${response.data.services.redis ? '✅' : '❌'}`);
            return true;
        } catch (error) {
            console.log('❌ Health check failed:', error.message);
            return false;
        }
    }

    async testVehicleEntry() {
        console.log('\n🚗 Testing vehicle entry...');
        try {
            const vehicleData = {
                licensePlate: `TEST${Date.now()}`,
                vehicleType: 'CAR',
                owner: {
                    name: 'Test Driver',
                    phone: '+1234567890',
                    email: 'test@example.com'
                }
            };

            const response = await this.client.post('/api/parking/entry', vehicleData);
            console.log('✅ Vehicle entry successful');
            console.log(`   Vehicle: ${response.data.data.vehicle.licensePlate}`);
            console.log(`   Spot: ${response.data.data.spot.spotId}`);
            console.log(`   Floor: ${response.data.data.spot.floorNumber}`);
            
            return response.data.data;
        } catch (error) {
            console.log('❌ Vehicle entry failed:', error.response?.data?.message || error.message);
            return null;
        }
    }

    async testVehicleExit(licensePlate) {
        console.log('\n🚪 Testing vehicle exit...');
        try {
            const response = await this.client.post('/api/parking/exit', {
                licensePlate,
                paymentMethod: 'CARD'
            });
            
            console.log('✅ Vehicle exit successful');
            console.log(`   Vehicle: ${response.data.data.vehicle.licensePlate}`);
            console.log(`   Fee: $${response.data.data.payment.fee}`);
            console.log(`   Duration: ${response.data.data.parking.durationHours} hour(s)`);
            
            return response.data.data;
        } catch (error) {
            console.log('❌ Vehicle exit failed:', error.response?.data?.message || error.message);
            return null;
        }
    }

    async testAvailability() {
        console.log('\n📊 Testing availability endpoint...');
        try {
            const response = await this.client.get('/api/parking/availability');
            console.log('✅ Availability check successful');
            
            const { availability } = response.data.data;
            console.log('   Vehicle Types:');
            Object.keys(availability).forEach(type => {
                const stats = availability[type];
                console.log(`     ${type}: ${stats.AVAILABLE || 0} available, ${stats.OCCUPIED || 0} occupied`);
            });
            
            return response.data.data;
        } catch (error) {
            console.log('❌ Availability check failed:', error.response?.data?.message || error.message);
            return null;
        }
    }

    async testVehicleStatus(licensePlate) {
        console.log(`\n🔍 Testing vehicle status for ${licensePlate}...`);
        try {
            const response = await this.client.get(`/api/parking/vehicle/${licensePlate}/status`);
            console.log('✅ Vehicle status check successful');
            console.log(`   Status: ${response.data.data.status}`);
            
            if (response.data.data.status === 'PARKED') {
                console.log(`   Spot: ${response.data.data.spot.spotId}`);
                console.log(`   Current Fee: $${response.data.data.parking.currentFee}`);
            }
            
            return response.data.data;
        } catch (error) {
            console.log('❌ Vehicle status check failed:', error.response?.data?.message || error.message);
            return null;
        }
    }

    async testAdminDashboard() {
        console.log('\n📈 Testing admin dashboard...');
        try {
            const response = await this.client.get('/api/admin/dashboard');
            console.log('✅ Admin dashboard successful');
            
            const { overview } = response.data.data;
            console.log(`   Total Spots: ${overview.totalSpots}`);
            console.log(`   Occupied: ${overview.occupiedSpots}`);
            console.log(`   Occupancy Rate: ${overview.occupancyRate}%`);
            console.log(`   Today's Revenue: $${overview.todayRevenue}`);
            
            return response.data.data;
        } catch (error) {
            console.log('❌ Admin dashboard failed:', error.response?.data?.message || error.message);
            return null;
        }
    }

    async runFullTest() {
        console.log(`🧪 Starting full API test suite on ${this.baseUrl}\n`);
        
        // Health check first
        const healthOk = await this.testHealth();
        if (!healthOk) {
            console.log('\n❌ Health check failed. Aborting tests.');
            return false;
        }

        // Test availability
        await this.testAvailability();

        // Test admin dashboard
        await this.testAdminDashboard();

        // Test parking flow
        const entryResult = await this.testVehicleEntry();
        if (entryResult) {
            const licensePlate = entryResult.vehicle.licensePlate;
            
            // Check vehicle status while parked
            await this.testVehicleStatus(licensePlate);
            
            // Wait a moment to simulate parking time
            console.log('\n⏳ Waiting 2 seconds to simulate parking time...');
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            // Test exit
            await this.testVehicleExit(licensePlate);
            
            // Check status after exit
            await this.testVehicleStatus(licensePlate);
        }

        console.log('\n🎉 Full API test completed!');
        return true;
    }
}

// CLI execution
async function main() {
    const args = process.argv.slice(2);
    
    if (args.includes('--help') || args.includes('-h')) {
        console.log(`
API Testing Script

Usage: node scripts/test-api.js [options] [test-name]

Options:
  --help, -h           Show this help message
  --url <url>          API base URL (default: http://localhost:3000)

Test Names:
  health              Test health endpoint only
  entry               Test vehicle entry only
  availability        Test availability endpoint only
  dashboard           Test admin dashboard only
  full                Run full test suite (default)

Examples:
  node scripts/test-api.js
  node scripts/test-api.js health
  node scripts/test-api.js --url http://localhost:3001 full
`);
        return;
    }

    const urlIndex = args.indexOf('--url');
    const baseUrl = urlIndex !== -1 ? args[urlIndex + 1] : BASE_URL;
    
    const testName = args.find(arg => !arg.startsWith('--')) || 'full';
    
    const tester = new ApiTester(baseUrl);
    
    try {
        switch (testName) {
            case 'health':
                await tester.testHealth();
                break;
            case 'entry':
                await tester.testVehicleEntry();
                break;
            case 'availability':
                await tester.testAvailability();
                break;
            case 'dashboard':
                await tester.testAdminDashboard();
                break;
            case 'full':
            default:
                await tester.runFullTest();
                break;
        }
    } catch (error) {
        console.error('❌ Test execution failed:', error.message);
        process.exit(1);
    }
}

// Only run if called directly
if (require.main === module) {
    main();
}

module.exports = ApiTester;
