/**
 * Model Design For ParkingFloor..!
 */

const mongoose = require("mongoose");

const parkingFloorSchema = new mongoose.Schema({
    floorNumber: {
        type: Number,
        required: true,
        index: true
    },
    totalSpots: {
        SMALL: {
            type: Number,
            default: 0
        },
        MEDIUM: {
            type: Number,
            default: 0
        },
        LARGE: {
            type: Number,
            default: 0
        }
    },
    layout: {
        width: Number,
        height: Number,
        sections: [{
            name: String,
            spots: [String]
        }]
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
    }
})


//Virtuals for the total spots!
parkingFloorSchema.virtual("totalSpotsCount").get(function () {
    return this.totalSpots.SMALL + this.totalSpots.MEDIUM + this.totalSpots.LARGE;
})

module.exports = mongoose.model("ParkingFloor", parkingFloorSchema)