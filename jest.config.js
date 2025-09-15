/**
 * Jest Configuration for Smart Parking System
 */

module.exports = {
    // Test environment
    testEnvironment: 'node',
    
    // Test file patterns
    testMatch: [
        '**/src/tests/**/*.test.js',
        '**/tests/**/*.test.js'
    ],
    
    // Setup files
    setupFilesAfterEnv: ['<rootDir>/src/tests/setup.js'],
    
    // Coverage settings
    collectCoverage: true,
    coverageDirectory: 'coverage',
    coverageReporters: ['text', 'lcov', 'html'],
    collectCoverageFrom: [
        'src/**/*.js',
        '!src/tests/**',
        '!src/app.js',
        '!coverage/**'
    ],
    
    // Coverage thresholds
    coverageThreshold: {
        global: {
            branches: 70,
            functions: 70,
            lines: 70,
            statements: 70
        }
    },
    
    // Module paths
    moduleDirectories: ['node_modules', 'src'],
    
    // Test timeout
    testTimeout: 30000,
    
    // Verbose output
    verbose: true,
    
    // Clear mocks between tests
    clearMocks: true,
    
    // Force exit after tests complete
    forceExit: true,
    
    // Detect open handles
    detectOpenHandles: true,
    
    // Globals for tests
    globals: {
        'process.env.NODE_ENV': 'test'
    }
};
