/**
 * Smart Parking Lot System - Main Application
 * Entry point for the parking management system
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

// Import local modules
const dbConnection = require('./db/connection');
const redisLock = require('./services/redisLock');
const routes = require('./routes');
const { globalErrorHandler, notFoundHandler } = require('./utils/errorHandler');

// Create Express application
const app = express();

// Trust proxy for accurate IP addresses
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'"],
            imgSrc: ["'self'", "data:", "https:"],
        },
    },
    crossOriginEmbedderPolicy: false
}));

// CORS configuration
app.use(cors({
    origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: true,
    maxAge: 86400 // 24 hours
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('combined'));
}

// Request ID middleware for tracing
app.use((req, res, next) => {
    req.id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
    res.setHeader('X-Request-ID', req.id);
    next();
});

// Rate limiting middleware (basic implementation)
const requestCounts = new Map();
const RATE_LIMIT = 100; // requests per minute
const WINDOW_SIZE = 60 * 1000; // 1 minute

app.use((req, res, next) => {
    const clientIP = req.ip || req.connection.remoteAddress;
    const now = Date.now();
    
    if (!requestCounts.has(clientIP)) {
        requestCounts.set(clientIP, { count: 1, resetTime: now + WINDOW_SIZE });
        return next();
    }
    
    const clientData = requestCounts.get(clientIP);
    
    if (now > clientData.resetTime) {
        clientData.count = 1;
        clientData.resetTime = now + WINDOW_SIZE;
        return next();
    }
    
    if (clientData.count >= RATE_LIMIT) {
        return res.status(429).json({
            success: false,
            message: 'Too many requests. Please try again later.',
            retryAfter: Math.ceil((clientData.resetTime - now) / 1000)
        });
    }
    
    clientData.count++;
    next();
});

// Health check endpoint (before routes to avoid middleware overhead)
app.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Smart Parking System is running',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: process.env.npm_package_version || '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        services: {
            database: dbConnection.getConnectionStatus().isConnected,
            redis: redisLock.connected || false
        }
    });
});

// API routes
app.use('/api', routes);

// Root endpoint
app.get('/', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Smart Parking Lot Management System API',
        version: '1.0.0',
        documentation: '/api/',
        health: '/health'
    });
});

// 404 handler for unmatched routes
app.use(notFoundHandler);

// Global error handling middleware
app.use(globalErrorHandler);

/**
 * Application initialization
 */
async function initializeApp() {
    try {
        console.log('🚀 Starting Smart Parking System...');
        
        // Connect to MongoDB
        await dbConnection.connect();
        console.log('✅ Database connected successfully');
        
        // Initialize Redis (already done in redisLock constructor)
        // Redis connection is handled automatically
        console.log('✅ Redis connection initialized');
        
        console.log('✅ All services initialized successfully');
        
    } catch (error) {
        console.error('❌ Failed to initialize application:', error);
        process.exit(1);
    }
}

/**
 * Graceful shutdown handling
 */
async function gracefulShutdown(signal) {
    console.log(`\n🔄 Received ${signal}. Starting graceful shutdown...`);
    
    try {
        // Close database connection
        await dbConnection.disconnect();
        console.log('✅ Database disconnected');
        
        // Close Redis connection
        await redisLock.close();
        console.log('✅ Redis disconnected');
        
        console.log('✅ Graceful shutdown completed');
        process.exit(0);
        
    } catch (error) {
        console.error('❌ Error during shutdown:', error);
        process.exit(1);
    }
}

// Handle graceful shutdown
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGUSR2', () => gracefulShutdown('SIGUSR2')); // nodemon restart

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
    console.error('💥 Uncaught Exception:', error);
    process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
    console.error('💥 Unhandled Promise Rejection at:', promise, 'reason:', reason);
    process.exit(1);
});

/**
 * Start the server
 */
async function startServer() {
    const PORT = process.env.PORT || 3000;
    const HOST = process.env.HOST || '0.0.0.0';
    
    try {
        await initializeApp();
        
        const server = app.listen(PORT, HOST, () => {
            console.log(`
🎉 Smart Parking System API is running!
🌐 Server: http://${HOST}:${PORT}
📚 API Docs: http://${HOST}:${PORT}/api/
🏥 Health Check: http://${HOST}:${PORT}/health
🏗️  Environment: ${process.env.NODE_ENV || 'development'}
⏰ Started at: ${new Date().toISOString()}
            `);
        });
        
        // Handle server errors
        server.on('error', (error) => {
            if (error.code === 'EADDRINUSE') {
                console.error(`❌ Port ${PORT} is already in use`);
            } else {
                console.error('❌ Server error:', error);
            }
            process.exit(1);
        });
        
        return server;
        
    } catch (error) {
        console.error('❌ Failed to start server:', error);
        process.exit(1);
    }
}

// Start the server if this file is run directly
if (require.main === module) {
    startServer();
}

module.exports = { app, startServer };
