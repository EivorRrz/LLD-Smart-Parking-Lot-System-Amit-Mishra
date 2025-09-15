const mongoose = require('mongoose');


const parkingTransactionSchema = new mongoose.Schema({
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true, index: true },
    spot: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkingSpot', required: true, index: true },
    entryAt: { type: Date, required: true, default: Date.now },
    exitAt: { type: Date, default: null },
    fee: { type: Number, default: 0 },
    status: { type: String, enum: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'], default: 'IN_PROGRESS' }
}, { timestamps: true });


module.exports = mongoose.model('ParkingTransaction', parkingTransactionSchema);