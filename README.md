# Smart Parking Lot Management System

A comprehensive backend system for managing smart parking lots with real-time vehicle tracking, automated space allocation, and fee calculation. Built with Node.js, MongoDB, and Redis.

## 🚀 Features

### Core Functionality
- **Automated Parking Spot Allocation**: Intelligent assignment based on vehicle type and availability
- **Real-time Entry/Exit Management**: Track vehicles entering and leaving the parking lot
- **Dynamic Fee Calculation**: Progressive pricing based on duration and vehicle type
- **Concurrency Handling**: Distributed locking with Redis to prevent race conditions
- **Real-time Availability Updates**: Live updates of parking space availability

### Vehicle Management
- Support for multiple vehicle types (BIKE, CAR, BUS)
- Vehicle registration and owner information management
- Parking history tracking
- Active session monitoring

### Administrative Features
- Comprehensive dashboard with statistics
- Revenue reporting and analytics
- Spot status management (maintenance, reserved, etc.)
- Force release capabilities for emergency situations
- Active session monitoring

### Technical Features
- **Redis Integration**: Distributed locking and caching for performance
- **MongoDB**: Robust data persistence with optimized indexes
- **RESTful API**: Clean and documented API endpoints
- **Error Handling**: Comprehensive error management and logging
- **Rate Limiting**: Built-in request rate limiting
- **Security**: Helmet.js for security headers, CORS configuration
- **Testing**: Comprehensive test suite with Jest

## 🏗️ Architecture

### System Components

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   API Gateway   │    │     Redis       │    │    MongoDB      │
│   (Express.js)  │◄──►│   (Caching &    │    │   (Primary      │
│                 │    │    Locking)     │    │    Database)    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │
         ▼
┌─────────────────┐
│   Controllers   │
│                 │
└─────────────────┘
         │
         ▼
┌─────────────────┐    ┌─────────────────┐
│    Services     │◄──►│     Models      │
│ (Business Logic)│    │ (Data Layer)    │
└─────────────────┘    └─────────────────┘
```

### Data Models

1. **ParkingLot**: Main parking facility configuration
2. **ParkingFloor**: Floor layout and capacity management
3. **ParkingSpot**: Individual parking spaces with status tracking
4. **Vehicle**: Vehicle information and owner details
5. **ParkingTransaction**: Entry/exit records with fee calculation

### Key Services

- **AllocationService**: Core parking allocation and release logic
- **RedisLock**: Distributed locking for concurrency control
- **ParkingLotManager**: Singleton pattern for lot management
- **FeeCalculation**: Progressive pricing algorithm

## 🛠️ Installation

### Prerequisites

- Node.js (v16 or higher)
- MongoDB (v5.0 or higher)
- Redis (v6.0 or higher)

### Setup

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd parking-lot-system-d
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   ```bash
   cp env.example .env
   # Edit .env with your configuration
   ```

4. **Start MongoDB and Redis**
   ```bash
   # MongoDB
   mongod --dbpath /your/db/path
   
   # Redis
   redis-server
   ```

5. **Seed the database**
   ```bash
   node src/db/seed.js
   ```

6. **Start the application**
   ```bash
   # Development
   npm run dev
   
   # Production
   npm start
   ```

## 📊 Database Schema

### ParkingSpot Collection
```javascript
{
  spotId: "F1-C001",           // Unique spot identifier
  type: "CAR",                 // BIKE, CAR, BUS
  status: "AVAILABLE",         // AVAILABLE, OCCUPIED, MAINTENANCE, RESERVED
  floorNumber: 1,              // Floor location
  assignedVehicle: ObjectId,   // Current vehicle (if occupied)
  occupiedAt: Date,            // Occupation timestamp
  position: {                  // Physical position
    x: 0, y: 0, section: "CAR"
  }
}
```

### ParkingTransaction Collection
```javascript
{
  vehicle: ObjectId,           // Vehicle reference
  spot: ObjectId,              // Spot reference
  entryAt: Date,               // Entry timestamp
  exitAt: Date,                // Exit timestamp (null if active)
  fee: Number,                 // Calculated fee
  status: "IN_PROGRESS"        // IN_PROGRESS, COMPLETED, CANCELLED
}
```

## 🔧 API Endpoints

### Parking Operations
```
POST   /api/parking/entry              # Vehicle entry
POST   /api/parking/exit               # Vehicle exit
GET    /api/parking/availability/:lotId?  # Get availability
GET    /api/parking/vehicle/:licensePlate/status   # Vehicle status
GET    /api/parking/vehicle/:licensePlate/history  # Parking history
```

### Administrative Operations
```
GET    /api/admin/dashboard/:lotId?     # Dashboard statistics
PUT    /api/admin/spot/:spotId/status   # Update spot status
GET    /api/admin/revenue               # Revenue reports
GET    /api/admin/sessions/active       # Active sessions
POST   /api/admin/spot/:spotId/force-release  # Emergency release
```

### System Endpoints
```
GET    /health                          # Health check
GET    /api/                           # API documentation
```

## 📝 Usage Examples

### Vehicle Entry
```bash
curl -X POST http://localhost:3000/api/parking/entry \
  -H "Content-Type: application/json" \
  -d '{
    "licensePlate": "ABC123",
    "vehicleType": "CAR",
    "owner": {
      "name": "John Doe",
      "phone": "+1234567890",
      "email": "john@example.com"
    }
  }'
```

### Vehicle Exit
```bash
curl -X POST http://localhost:3000/api/parking/exit \
  -H "Content-Type: application/json" \
  -d '{
    "licensePlate": "ABC123",
    "paymentMethod": "CARD"
  }'
```

### Check Availability
```bash
curl -X GET http://localhost:3000/api/parking/availability
```

## 🧪 Testing

Run the comprehensive test suite:

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:coverage

# Run specific test file
npm test -- parking.test.js

# Run tests in watch mode
npm test -- --watch
```

### Test Coverage
- Unit tests for all services
- Integration tests for API endpoints
- Database operation tests
- Redis functionality tests
- Error handling scenarios

## 📈 Performance Considerations

### Optimizations Implemented

1. **Database Indexing**
   - Compound indexes on frequently queried fields
   - Text indexes for search functionality
   - Optimized aggregation pipelines

2. **Redis Caching**
   - Availability data caching (2-minute TTL)
   - Allocation caching for quick lookups
   - Distributed locking for concurrency

3. **Connection Management**
   - MongoDB connection pooling
   - Redis connection reuse
   - Graceful shutdown handling

4. **Query Optimization**
   - Aggregation pipelines for statistics
   - Selective field projection
   - Pagination for large datasets

## 🔒 Security Features

- **Helmet.js**: Security headers and protection
- **CORS**: Configurable cross-origin resource sharing
- **Rate Limiting**: Request rate limiting per IP
- **Input Validation**: Joi schema validation
- **Error Handling**: Secure error responses

## 🔧 Configuration

### Environment Variables

```bash
# Server
NODE_ENV=development
PORT=3000
HOST=0.0.0.0

# Database
MONGODB_URI=mongodb://localhost:27017/parking_lot_system

# Redis
REDIS_URL=redis://localhost:6379

# Security
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001

# Features
RATE_LIMIT_REQUESTS_PER_MINUTE=100
```

## 📚 API Documentation

### Response Format

All API responses follow a consistent format:

```javascript
{
  "success": true|false,
  "message": "Description of the operation",
  "data": {}, // Response data (success only)
  "errors": [], // Error details (failure only)
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```


Built By Amit-Mishra for efficient parking management
