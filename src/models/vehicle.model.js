const mongoose = require('mongoose');


const vehicleSchema = new mongoose.Schema({
licensePlate: { type: String, required: true, unique: true, trim: true, uppercase: true, index: true },
type: { type: String, enum: ['BIKE','CAR','BUS'], index: true },
owner: { name: String, phone: String, email: String },
isActive: { type: Boolean, default: true, index: true }
}, { timestamps: true, toJSON: { virtuals: true, transform(doc,ret){ delete ret._id; return ret;} }, toObject:{virtuals:true} });


vehicleSchema.virtual('displayName').get(function(){ return `${this.licensePlate}(${this.type})`; });
vehicleSchema.methods.toSummary = function(){ return { id: this._id, licensePlate: this.licensePlate, type: this.type, displayName: this.displayName, createdAt: this.createdAt }; };
vehicleSchema.pre('save', function(next){ if (this.licensePlate) this.licensePlate = this.licensePlate.toUpperCase().trim(); next(); });


module.exports = mongoose.model('Vehicle', vehicleSchema);