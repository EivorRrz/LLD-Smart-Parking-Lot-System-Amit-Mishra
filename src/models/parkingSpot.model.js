/**
 * Model Design For ParkingSpot..!
 */
const mongoose = require("mongoose");

const parkingSpotSchema = new mongoose.Schema({
    spotId: {
        type: String,
        required: true,
        unique: true,
        index: true,//can be used for the indexing in the db!!!
    },
    type: {
        type: String,
        required: true,
        enum: ['BIKE', 'CAR', 'BUS'],
        index: true,
    },
    status: {
        type: String,
        required: true,
        enum: ['AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'RESERVED'],
        index: true,
    },
    floorNumber: {
        type: Number,
        required: true,
        index: true,
    },
    assignedVehicle: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Vehicle',
        default: null,
        index: true,
    },
    occupiedAt: {
        type: Date,
        default: null,
    },
    position: {
        x: Number,
        y: Number,
        section: String,
    }
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: function (doc, ret) {
            delete ret.id;
            return ret;

        }

    }
})

//index for maximizing the performance of the db!!!
//all will be from old to new!
parkingSpotSchema.index({
    status: 1,
    type: 1,
    floorNumber: 1
});
parkingSpotSchema.index({
    floorNumber: 1,
    status: 1
})

module.exports = mongoose.model("ParkingSpot", parkingSpotSchema)