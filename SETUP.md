# Quick Setup Guide

## Prerequisites

Before running the Smart Parking System, ensure you have the following installed:

1. **Node.js** (v16 or higher)
   ```bash
   node --version
   ```

2. **MongoDB** (v5.0 or higher)
   ```bash
   mongod --version
   ```

3. **Redis** (v6.0 or higher)
   ```bash
   redis-server --version
   ```

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Services

**Start MongoDB:**
```bash
# Option 1: Using MongoDB service
sudo systemctl start mongod

# Option 2: Direct startup
mongod --dbpath /path/to/your/db
```

**Start Redis:**
```bash
# Option 1: Using Redis service
sudo systemctl start redis

# Option 2: Direct startup
redis-server
```

### 3. Environment Configuration
```bash
# Copy environment template
cp env.example .env

# Edit configuration (optional - defaults work for local development)
nano .env
```

### 4. Seed Database
```bash
npm run seed
```

### 5. Start Application
```bash
# Development mode (with auto-reload)
npm run dev

# Production mode
npm start
```

The API will be available at: http://localhost:3000

## Verification

### Test API Health
```bash
curl http://localhost:3000/health
```

### Run API Tests
```bash
npm run test:api
```

### Run Unit Tests
```bash
npm test
```

## Quick API Examples

### Vehicle Entry
```bash
curl -X POST http://localhost:3000/api/parking/entry \
  -H "Content-Type: application/json" \
  -d '{
    "licensePlate": "ABC123",
    "vehicleType": "CAR",
    "owner": {
      "name": "John Doe",
      "phone": "+1234567890"
    }
  }'
```

### Check Availability
```bash
curl http://localhost:3000/api/parking/availability
```

### Vehicle Exit
```bash
curl -X POST http://localhost:3000/api/parking/exit \
  -H "Content-Type: application/json" \
  -d '{"licensePlate": "ABC123"}'
```

## Troubleshooting

### Common Issues

1. **MongoDB Connection Error**
   - Ensure MongoDB is running: `sudo systemctl status mongod`
   - Check connection string in `.env` file

2. **Redis Connection Error**
   - Ensure Redis is running: `sudo systemctl status redis`
   - Check Redis URL in `.env` file

3. **Port Already in Use**
   - Change PORT in `.env` file
   - Or stop the process using the port: `lsof -ti:3000 | xargs kill`

4. **Permission Errors**
   - Ensure user has write permissions to database directories
   - Run with appropriate user privileges

### Logs and Debugging

- Application logs are output to console
- Set `DEBUG=true` in `.env` for verbose logging
- Check MongoDB logs: `tail -f /var/log/mongodb/mongod.log`
- Check Redis logs: `tail -f /var/log/redis/redis-server.log`

## Development Workflow

1. **Make Changes**
   - Code changes trigger auto-reload in dev mode
   - API documentation at: http://localhost:3000/api/

2. **Test Changes**
   ```bash
   npm test                 # Unit tests
   npm run test:api         # API integration tests
   npm run test:coverage    # Coverage report
   ```

3. **Database Operations**
   ```bash
   npm run seed            # Populate with sample data
   npm run seed:clear      # Clear and repopulate
   ```

## Production Deployment

1. Set `NODE_ENV=production` in `.env`
2. Configure production MongoDB cluster
3. Set up Redis cluster for high availability
4. Use process manager (PM2) for production:
   ```bash
   npm install -g pm2
   pm2 start src/app.js --name parking-system
   ```

## Support

- API Documentation: http://localhost:3000/api/
- Health Check: http://localhost:3000/health
- Test Suite: `npm test`

For issues, check the main [README.md](README.md) for detailed documentation.
