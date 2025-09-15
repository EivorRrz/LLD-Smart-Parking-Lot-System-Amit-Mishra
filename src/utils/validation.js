/**
 * Validation Utilities
 * Common validation functions and middleware
 */

const Joi = require('joi');

/**
 * Express middleware to validate request body against Joi schema
 * @param {Joi.Schema} schema - Joi validation schema
 * @returns {Function} Express middleware function
 */
const validateRequest = (schema) => {
    return (req, res, next) => {
        const { error, value } = schema.validate(req.body, {
            abortEarly: false,
            allowUnknown: false,
            stripUnknown: true
        });

        if (error) {
            return res.status(400).json({
                success: false,
                message: 'Validation error',
                errors: error.details.map(detail => ({
                    field: detail.path.join('.'),
                    message: detail.message,
                    value: detail.context.value
                }))
            });
        }

        req.body = value;
        next();
    };
};

/**
 * Validate query parameters
 * @param {Joi.Schema} schema - Joi validation schema
 * @returns {Function} Express middleware function
 */
const validateQuery = (schema) => {
    return (req, res, next) => {
        const { error, value } = schema.validate(req.query, {
            abortEarly: false,
            allowUnknown: true,
            stripUnknown: false
        });

        if (error) {
            return res.status(400).json({
                success: false,
                message: 'Query validation error',
                errors: error.details.map(detail => ({
                    field: detail.path.join('.'),
                    message: detail.message,
                    value: detail.context.value
                }))
            });
        }

        req.query = value;
        next();
    };
};

/**
 * Common Joi schemas
 */
const schemas = {
    licensePlate: Joi.string()
        .pattern(/^[A-Z0-9]+$/)
        .min(3)
        .max(10)
        .uppercase()
        .required()
        .messages({
            'string.pattern.base': 'License plate must contain only uppercase letters and numbers',
            'string.min': 'License plate must be at least 3 characters long',
            'string.max': 'License plate must not exceed 10 characters'
        }),

    vehicleType: Joi.string()
        .valid('BIKE', 'CAR', 'BUS')
        .required()
        .messages({
            'any.only': 'Vehicle type must be one of: BIKE, CAR, BUS'
        }),

    spotStatus: Joi.string()
        .valid('AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'RESERVED')
        .required()
        .messages({
            'any.only': 'Spot status must be one of: AVAILABLE, OCCUPIED, MAINTENANCE, RESERVED'
        }),

    pagination: Joi.object({
        page: Joi.number().integer().min(1).default(1),
        limit: Joi.number().integer().min(1).max(100).default(10)
    }),

    dateRange: Joi.object({
        startDate: Joi.date().iso(),
        endDate: Joi.date().iso().min(Joi.ref('startDate'))
    }).with('startDate', 'endDate'),

    owner: Joi.object({
        name: Joi.string().trim().min(2).max(100).required(),
        phone: Joi.string().pattern(/^\+?[\d\s\-\(\)]+$/).optional(),
        email: Joi.string().email().optional()
    })
};

/**
 * Specific validation schemas for different endpoints
 */
const validationSchemas = {
    vehicleEntry: Joi.object({
        licensePlate: schemas.licensePlate,
        vehicleType: schemas.vehicleType,
        owner: schemas.owner.optional(),
        preferredLotId: Joi.string().optional()
    }),

    vehicleExit: Joi.object({
        licensePlate: schemas.licensePlate,
        paymentMethod: Joi.string().valid('CASH', 'CARD', 'DIGITAL').default('CASH')
    }),

    updateSpotStatus: Joi.object({
        status: schemas.spotStatus,
        reason: Joi.string().trim().max(200).optional(),
        estimatedAvailableAt: Joi.date().iso().optional()
    }),

    forceRelease: Joi.object({
        reason: Joi.string().trim().min(5).max(200).required(),
        adminNote: Joi.string().trim().max(500).optional()
    }),

    revenueQuery: schemas.pagination.keys({
        startDate: Joi.date().iso(),
        endDate: Joi.date().iso().min(Joi.ref('startDate')),
        groupBy: Joi.string().valid('hour', 'day', 'month').default('day')
    }),

    activeSessionsQuery: schemas.pagination.keys({
        floor: Joi.number().integer().min(1).max(50),
        vehicleType: schemas.vehicleType.optional()
    })
};

/**
 * Custom validation functions
 */
const customValidators = {
    /**
     * Validate if license plate format is acceptable
     * @param {string} licensePlate 
     * @returns {boolean}
     */
    isValidLicensePlate: (licensePlate) => {
        const cleaned = licensePlate.replace(/[\s\-]/g, '').toUpperCase();
        return /^[A-Z0-9]{3,10}$/.test(cleaned);
    },

    /**
     * Validate if date is not in the future (for entry times)
     * @param {Date} date 
     * @returns {boolean}
     */
    isNotFutureDate: (date) => {
        return new Date(date) <= new Date();
    },

    /**
     * Validate spot ID format
     * @param {string} spotId 
     * @returns {boolean}
     */
    isValidSpotId: (spotId) => {
        return /^F\d+-[A-Z]+\d+$/.test(spotId);
    }
};

/**
 * Error response formatter
 * @param {string} message 
 * @param {Array} errors 
 * @returns {Object}
 */
const formatValidationError = (message, errors = []) => {
    return {
        success: false,
        message,
        errors,
        timestamp: new Date().toISOString()
    };
};

module.exports = {
    validateRequest,
    validateQuery,
    schemas,
    validationSchemas,
    customValidators,
    formatValidationError
};
