/**
 * MongoDB Database Connection Configuration
 */

const mongoose = require('mongoose');

class DatabaseConnection {
    constructor() {
        this.isConnected = false;
        this.connectionOptions = {
            useNewUrlParser: true,
            useUnifiedTopology: true,
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 45000,
            bufferCommands: false,
            bufferMaxEntries: 0
        };
    }

    async connect() {
        try {
            if (this.isConnected) {
                console.log('Database already connected');
                return;
            }

            const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/parking_lot_system';
            
            mongoose.connection.on('connected', () => {
                console.log('MongoDB connected successfully');
                this.isConnected = true;
            });

            mongoose.connection.on('error', (err) => {
                console.error('MongoDB connection error:', err);
                this.isConnected = false;
            });

            mongoose.connection.on('disconnected', () => {
                console.log('MongoDB disconnected');
                this.isConnected = false;
            });

            // Graceful shutdown
            process.on('SIGINT', async () => {
                await this.disconnect();
                process.exit(0);
            });

            await mongoose.connect(mongoURI, this.connectionOptions);
            
        } catch (error) {
            console.error('Failed to connect to MongoDB:', error);
            throw error;
        }
    }

    async disconnect() {
        try {
            if (mongoose.connection.readyState !== 0) {
                await mongoose.disconnect();
                console.log('MongoDB disconnected successfully');
            }
            this.isConnected = false;
        } catch (error) {
            console.error('Error disconnecting from MongoDB:', error);
            throw error;
        }
    }

    getConnectionStatus() {
        return {
            isConnected: this.isConnected,
            readyState: mongoose.connection.readyState,
            states: {
                0: 'disconnected',
                1: 'connected',
                2: 'connecting',
                3: 'disconnecting'
            }
        };
    }
}

const dbConnection = new DatabaseConnection();

module.exports = dbConnection;
