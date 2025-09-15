/**
 * core allocation + concurrency handling
 */

//Imports!
const ParkingSpot = require("../models/parkingSpot.model.js");
const ParkingTransaction = require("../models/parkingTransaction.model.js");
const Vehicle = require("../models/vehicle.model.js");
const redisLock = require("./redisLock.js");

//Core Function!
/**
 * Takes A Vehicle Id and PreferredLotId..!
 * Finds the nearest available spot
 */
async function allocateSpotForVehicle(vehicleId, preferredLotId) {
  //Acquire the lock..!
  const lockKey = `lot:${preferredLotId}:alloc`;
  const lockValue = await redisLock.lock(lockKey);
  /**
   * A lock is acquired on the lot.
   * Prevents two vehicles being assigned the same spot at the same time..!
   * Only one allocation per lot can run at a time...!
   */

  try {
    //Find the vehicle
    const vehicle = await Vehicle.findById(vehicleId);
    if (!vehicle) throw new Error("Vehicle not found");

    //Find an available spot
    //update atomic db so other wont use it!
    const spot = await ParkingSpot.findOneAndUpdate(
      {
        type: vehicle.type,
        status: "AVAILABLE",
      },
      {
        $set: {
          status: "OCCUPIED",
          assignedVehicle: vehicle._id,
          occupiedAt: new Date(),
        },
      },
      {
        sort: {
          floorNumber: 1,
        },
        new: true,
      }
    );

    if (!spot) {
      throw new Error(`No available ${vehicle.type} parking spots`);
    }

    //Create a parking transaction
    const tx = await ParkingTransaction.create({
      vehicle: vehicle._id,
      spot: spot._id,
      entryAt: new Date(),
      status: "IN_PROGRESS",
    });

    // Cache the allocation for quick lookups
    await redisLock.set(`allocation:${vehicle._id}`, {
      spotId: spot._id,
      entryAt: tx.entryAt,
      vehicleType: vehicle.type
    }, 86400); // 24 hours cache

    return { spot, tx };
  } finally {
    await redisLock.unlock(lockKey, lockValue);
  }
}

/**
 * Release a parking spot when vehicle exits
 * @param {string} vehicleId - Vehicle ID
 * @returns {Object} Transaction with calculated fee
 */
async function releaseSpot(vehicleId) {
  const lockKey = `vehicle:${vehicleId}:exit`;
  const lockValue = await redisLock.lock(lockKey);

  try {
    // Find active transaction
    const transaction = await ParkingTransaction.findOne({
      vehicle: vehicleId,
      status: "IN_PROGRESS"
    }).populate('vehicle spot');

    if (!transaction) {
      throw new Error("No active parking transaction found");
    }

    // Calculate parking fee
    const fee = calculateParkingFee(
      transaction.entryAt,
      new Date(),
      transaction.vehicle.type
    );

    // Update spot status
    await ParkingSpot.findByIdAndUpdate(transaction.spot._id, {
      $set: {
        status: "AVAILABLE",
        assignedVehicle: null,
        occupiedAt: null
      }
    });

    // Complete transaction
    const completedTx = await ParkingTransaction.findByIdAndUpdate(
      transaction._id,
      {
        $set: {
          exitAt: new Date(),
          fee: fee,
          status: "COMPLETED"
        }
      },
      { new: true }
    ).populate('vehicle spot');

    // Clear cache
    await redisLock.del(`allocation:${vehicleId}`);

    // Update parking lot availability cache
    await updateAvailabilityCache(transaction.spot.floorNumber);

    return completedTx;
  } finally {
    await redisLock.unlock(lockKey, lockValue);
  }
}

/**
 * Calculate parking fee based on duration and vehicle type
 * @param {Date} entryTime 
 * @param {Date} exitTime 
 * @param {string} vehicleType 
 * @returns {number} Fee amount
 */
function calculateParkingFee(entryTime, exitTime, vehicleType) {
  const durationMs = exitTime.getTime() - entryTime.getTime();
  const durationHours = Math.ceil(durationMs / (1000 * 60 * 60)); // Round up to next hour

  // Base rates per hour
  const rates = {
    BIKE: 10,
    CAR: 20,
    BUS: 40
  };

  const baseRate = rates[vehicleType] || rates.CAR;
  
  // Progressive pricing: first 2 hours normal rate, then 50% more
  let fee = 0;
  if (durationHours <= 2) {
    fee = durationHours * baseRate;
  } else {
    fee = (2 * baseRate) + ((durationHours - 2) * baseRate * 1.5);
  }

  return Math.round(fee * 100) / 100; // Round to 2 decimal places
}

/**
 * Update availability cache for real-time updates
 * @param {number} floorNumber 
 */
async function updateAvailabilityCache(floorNumber) {
  try {
    const availability = await ParkingSpot.aggregate([
      { $match: { floorNumber: floorNumber } },
      {
        $group: {
          _id: { type: "$type", status: "$status" },
          count: { $sum: 1 }
        }
      }
    ]);

    const cacheKey = `availability:floor:${floorNumber}`;
    await redisLock.set(cacheKey, availability, 300); // 5 minutes cache
  } catch (error) {
    console.error('Error updating availability cache:', error);
  }
}

/**
 * Get real-time parking availability
 * @param {string} lotId - Parking lot ID
 * @returns {Object} Availability statistics
 */
async function getAvailability(lotId) {
  try {
    // Try cache first
    const cacheKey = `availability:lot:${lotId}`;
    let availability = await redisLock.get(cacheKey);

    if (!availability) {
      // Cache miss - query database
      availability = await ParkingSpot.aggregate([
        {
          $group: {
            _id: { type: "$type", status: "$status" },
            count: { $sum: 1 }
          }
        }
      ]);

      // Cache for 2 minutes
      await redisLock.set(cacheKey, availability, 120);
    }

    // Format response
    const formatted = {
      BIKE: { AVAILABLE: 0, OCCUPIED: 0, MAINTENANCE: 0, RESERVED: 0 },
      CAR: { AVAILABLE: 0, OCCUPIED: 0, MAINTENANCE: 0, RESERVED: 0 },
      BUS: { AVAILABLE: 0, OCCUPIED: 0, MAINTENANCE: 0, RESERVED: 0 }
    };

    availability.forEach(item => {
      if (formatted[item._id.type]) {
        formatted[item._id.type][item._id.status] = item.count;
      }
    });

    return formatted;
  } catch (error) {
    console.error('Error getting availability:', error);
    throw error;
  }
}

/**
 * Find nearest available spot with optimization
 * @param {string} vehicleType 
 * @param {number} preferredFloor 
 * @returns {Object} Best available spot
 */
async function findOptimalSpot(vehicleType, preferredFloor = 1) {
  try {
    // Query with preference for lower floors (closer to entrance)
    const spot = await ParkingSpot.findOne({
      type: vehicleType,
      status: "AVAILABLE"
    }).sort({
      floorNumber: 1,
      'position.section': 1,
      spotId: 1
    });

    return spot;
  } catch (error) {
    console.error('Error finding optimal spot:', error);
    throw error;
  }
}

module.exports = { 
  allocateSpotForVehicle,
  releaseSpot,
  calculateParkingFee,
  getAvailability,
  findOptimalSpot,
  updateAvailabilityCache
};
