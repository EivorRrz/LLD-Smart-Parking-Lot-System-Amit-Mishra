#!/usr/bin/env node
/**
 * Database Seeding Script
 * Run this script to populate the database with initial data
 */

const seeder = require('../src/db/seed');
const dbConnection = require('../src/db/connection');

async function main() {
    try {
        console.log('🌱 Starting database seeding...');
        
        // Connect to database
        await dbConnection.connect();
        
        // Run seeder
        const result = await seeder.seed();
        
        console.log('\n✅ Database seeded successfully!');
        console.log(`📊 Summary:`);
        console.log(`   - Parking lot: ${result.parkingLot.name}`);
        console.log(`   - Total spots: ${result.totalSpots}`);
        console.log(`   - Sample vehicles: ${result.vehicleCount}`);
        
        // Disconnect
        await dbConnection.disconnect();
        
        process.exit(0);
        
    } catch (error) {
        console.error('❌ Seeding failed:', error.message);
        process.exit(1);
    }
}

// Handle script arguments
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
    console.log(`
Usage: node scripts/seed-database.js [options]

Options:
  --help, -h     Show this help message
  --clear        Clear existing data before seeding
  --verbose      Show verbose output

Examples:
  node scripts/seed-database.js
  node scripts/seed-database.js --clear
  npm run seed
`);
    process.exit(0);
}

if (args.includes('--clear')) {
    console.log('⚠️  Will clear existing data before seeding...');
}

main();
