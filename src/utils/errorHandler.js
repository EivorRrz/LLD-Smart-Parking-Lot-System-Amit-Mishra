/**
 * Error Handler Utilities
 * Centralized error handling and logging
 */

/**
 * Custom error class for application errors
 */
class AppError extends Error {
    constructor(message, statusCode, isOperational = true) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        this.timestamp = new Date().toISOString();

        Error.captureStackTrace(this, this.constructor);
    }
}

/**
 * Async error handler wrapper
 * Catches async errors and passes them to error middleware
 */
const asyncHandler = (fn) => {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
};

/**
 * Global error handling middleware
 */
const globalErrorHandler = (err, req, res, next) => {
    let error = { ...err };
    error.message = err.message;

    // Log error
    console.error('Error:', {
        message: err.message,
        stack: err.stack,
        timestamp: new Date().toISOString(),
        url: req.originalUrl,
        method: req.method,
        ip: req.ip,
        userAgent: req.get('User-Agent')
    });

    // Mongoose bad ObjectId
    if (err.name === 'CastError') {
        const message = 'Invalid ID format';
        error = new AppError(message, 400);
    }

    // Mongoose duplicate key
    if (err.code === 11000) {
        const field = Object.keys(err.keyValue)[0];
        const message = `Duplicate ${field}. Please use a different value.`;
        error = new AppError(message, 400);
    }

    // Mongoose validation error
    if (err.name === 'ValidationError') {
        const errors = Object.values(err.errors).map(val => val.message);
        const message = `Validation Error: ${errors.join(', ')}`;
        error = new AppError(message, 400);
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        const message = 'Invalid token. Please log in again.';
        error = new AppError(message, 401);
    }

    if (err.name === 'TokenExpiredError') {
        const message = 'Token expired. Please log in again.';
        error = new AppError(message, 401);
    }

    // Redis connection errors
    if (err.message && err.message.includes('Redis')) {
        const message = 'Cache service temporarily unavailable';
        error = new AppError(message, 503);
    }

    // MongoDB connection errors
    if (err.message && err.message.includes('MongoDB')) {
        const message = 'Database service temporarily unavailable';
        error = new AppError(message, 503);
    }

    res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Internal Server Error',
        ...(process.env.NODE_ENV === 'development' && {
            error: err,
            stack: err.stack
        }),
        timestamp: new Date().toISOString()
    });
};

/**
 * 404 Not Found handler
 */
const notFoundHandler = (req, res, next) => {
    const message = `Route ${req.originalUrl} not found`;
    const error = new AppError(message, 404);
    next(error);
};

/**
 * Validation error formatter
 */
const handleValidationError = (errors) => {
    const formattedErrors = errors.map(error => ({
        field: error.path,
        message: error.message,
        value: error.value
    }));

    return new AppError('Validation failed', 400, true, formattedErrors);
};

/**
 * Database error formatter
 */
const handleDatabaseError = (error) => {
    if (error.code === 11000) {
        // Duplicate key error
        const field = Object.keys(error.keyValue)[0];
        return new AppError(`${field} already exists`, 409);
    }

    if (error.name === 'ValidationError') {
        const errors = Object.values(error.errors).map(err => err.message);
        return new AppError(`Validation failed: ${errors.join(', ')}`, 400);
    }

    return new AppError('Database operation failed', 500);
};

/**
 * Redis error formatter
 */
const handleRedisError = (error) => {
    console.error('Redis Error:', error);
    
    if (error.message.includes('ECONNREFUSED')) {
        return new AppError('Cache service unavailable', 503);
    }

    if (error.message.includes('timeout')) {
        return new AppError('Cache operation timed out', 408);
    }

    return new AppError('Cache service error', 500);
};

/**
 * Business logic error types
 */
const ErrorTypes = {
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    NOT_FOUND: 'NOT_FOUND',
    UNAUTHORIZED: 'UNAUTHORIZED',
    FORBIDDEN: 'FORBIDDEN',
    CONFLICT: 'CONFLICT',
    RATE_LIMIT: 'RATE_LIMIT',
    SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
    BUSINESS_LOGIC_ERROR: 'BUSINESS_LOGIC_ERROR'
};

/**
 * Create specific error types
 */
const createError = {
    notFound: (resource) => new AppError(`${resource} not found`, 404),
    validation: (message) => new AppError(message, 400),
    conflict: (message) => new AppError(message, 409),
    unauthorized: (message = 'Unauthorized access') => new AppError(message, 401),
    forbidden: (message = 'Access forbidden') => new AppError(message, 403),
    serviceUnavailable: (service) => new AppError(`${service} service unavailable`, 503),
    businessLogic: (message) => new AppError(message, 422)
};

module.exports = {
    AppError,
    asyncHandler,
    globalErrorHandler,
    notFoundHandler,
    handleValidationError,
    handleDatabaseError,
    handleRedisError,
    ErrorTypes,
    createError
};
