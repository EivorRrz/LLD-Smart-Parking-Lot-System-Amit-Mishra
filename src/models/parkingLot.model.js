/**
 * Model Design For ParkingLot..!
 */

const mongoose = require("mongoose");
const parkingFloorSchema = require("./parkingFloor.model.js");

const parkingLotSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        index: true,
    },
    location: {
        address: {
            type: String,
            required: true,
        },
        city: {
            type: String,
            required: true,
        },
        coordinates: {
            latitude: Number,
            longitude: Number,
        },
        ZipCode: {
            type: Number
        }
    },
    floors: [parkingFloorSchema],//embedded model!
    configurations: {
        operatingHours: {
            open: String,
            close: String,
            trim: true,
            timeZone: {
                type: String,
                default: "UTC"
            }
        },
        pricing: {
            //for the strategy pricing and later we can take for the strategy for better pricing pattern..!
            strategy: {//means for the pricing part !
                type: String,
                default: "hourly"
            },
            rates: {
                BIKE: {
                    type: Number,
                    default: 10
                },
                CAR: {
                    type: Number,
                    default: 20
                },
                BUS: {
                    type: Number,
                    default: 40
                },
                features: [String]
            },
            capacity: {
                total: { type: Boolean, default: true },
                SMALL: { type: Number, default: 0 },
                MEDIUM: { type: Number, default: 0 },
                LARGE: { type: Number, default: 0 }
            },
            isActive: { type: Boolean, default: true }
        }
    }

}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: function (doc, ret) {
            delete ret.__v;//version key!
            return ret;
        }
    }
})

//Index for better performance track!
parkingLotSchema.index({
    "location.city": 1,
    isActive: 1
})
parkingFloorSchema.index({
    name: "text", "location.address": text
})

//methods !
parkingLotSchema.methods.updateCapacity = function () {
    let small = 0, medium = 0, large = 0;
    this.floors.forEach(f => { if (f.isActive) { small += f.totalSpots.SMALL; medium += f.totalSpots.MEDIUM; large += f.totalSpots.LARGE; } });
    this.capacity = { total: small + medium + large, SMALL: small, MEDIUM: medium, LARGE: large };
};

//pre-save hooK!
parkingLotSchema.pre("save", function (next) {
    this.updateCapacity();
    //before saving the data
    //update the capacity!
})

module.exports = mongoose.model('ParkingLot', parkingLotSchema);