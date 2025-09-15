/**
 * Jest Test Setup
 * Global test configuration and utilities
 */

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://localhost:27017/parking_test';
process.env.REDIS_URL = 'redis://localhost:6379';

// Increase timeout for database operations
jest.setTimeout(30000);

// Global test utilities
global.testUtils = {
    /**
     * Create a mock vehicle object
     */
    createMockVehicle: (overrides = {}) => ({
        licensePlate: 'TEST123',
        type: 'CAR',
        owner: {
            name: 'Test Driver',
            phone: '+1234567890',
            email: 'test@example.com'
        },
        ...overrides
    }),

    /**
     * Create a mock parking spot object
     */
    createMockSpot: (overrides = {}) => ({
        spotId: 'F1-C001',
        type: 'CAR',
        status: 'AVAILABLE',
        floorNumber: 1,
        position: {
            section: 'CAR',
            x: 0,
            y: 0
        },
        ...overrides
    }),

    /**
     * Wait for a specified amount of time
     */
    sleep: (ms) => new Promise(resolve => setTimeout(resolve, ms)),

    /**
     * Generate random license plate
     */
    generateLicensePlate: () => {
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const numbers = '0123456789';
        let result = '';
        
        // 3 letters
        for (let i = 0; i < 3; i++) {
            result += letters.charAt(Math.floor(Math.random() * letters.length));
        }
        
        // 3 numbers
        for (let i = 0; i < 3; i++) {
            result += numbers.charAt(Math.floor(Math.random() * numbers.length));
        }
        
        return result;
    },

    /**
     * Generate random spot ID
     */
    generateSpotId: (floor = 1, type = 'CAR') => {
        const typePrefix = type === 'BIKE' ? 'B' : type === 'BUS' ? 'BUS' : 'C';
        const number = Math.floor(Math.random() * 999) + 1;
        return `F${floor}-${typePrefix}${number.toString().padStart(3, '0')}`;
    }
};

// Console warning for missing environment variables
const requiredEnvVars = ['MONGODB_URI', 'REDIS_URL'];
const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

if (missingVars.length > 0) {
    console.warn('⚠️  Missing environment variables for tests:', missingVars.join(', '));
    console.warn('Tests may fail if MongoDB or Redis are not available');
}

// Global error handlers for tests
process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection in test:', reason);
});

process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception in test:', error);
});

// Global beforeAll hook
beforeAll(async () => {
    console.log('🧪 Starting test suite...');
});

// Global afterAll hook
afterAll(async () => {
    console.log('✅ Test suite completed');
});
