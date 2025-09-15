/**
 * ParkingLotManager Service..!
 * //SINGLETON DESIGN PATTERN..!
 */

const ParkingSpot = require("../models/parkingSpot.model.js");
const ParkingLot = require("../models/parkingLot.model.js");

//Instance!
class ParkingLotManager {
    constructor() {
        //it will check if there is present a manager instance or not!
        //if there return that particular part!
        //and use that as instance!
        if (ParkingLotManager._instance) return ParkingLotManager._instance;
        this.cache = new Map();//to store!
        ParkingLotManager._instance = this;//so that we can use this...!        
    }

    static getInstance() {
        return new ParkingLotManager();//means creating the instance!
    }

    async refreshCache(lotId) {
        //this lotId will come from the ParkingLot!!!
        // read aggregate counts from DB and store locally
        //helps fast 
        const lot = await ParkingLot.findById(lotId);
        if (!lot) throw new Error("Parking Lot not found");
        //if there is present then update the cache!
        this.cache.set(lotId, {
            capacity: lot.capacity,
        })
    }
}
module.exports = ParkingLotManager.getInstance();//so everyTime we call it creating from the parent
