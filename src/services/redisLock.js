/**
 * Redis Distributed Lock Service
 * Implements proper distributed locking with Redis
 */

const { createClient } = require('redis');

class RedisLock {
    constructor() {
        this.client = null;
        this.connected = false;
        this.init();
    }

    async init() {
        try {
            this.client = createClient({
                url: process.env.REDIS_URL || 'redis://localhost:6379',
                retry_strategy: (times) => Math.min(times * 50, 2000)
            });

            this.client.on('error', (err) => {
                console.error('Redis Client Error:', err);
                this.connected = false;
            });

            this.client.on('connect', () => {
                console.log('Connected to Redis');
                this.connected = true;
            });

            await this.client.connect();
        } catch (error) {
            console.error('Failed to connect to Redis:', error);
            this.connected = false;
        }
    }

    /**
     * Acquire a distributed lock
     * @param {string} key - Lock key
     * @param {number} timeout - Lock timeout in milliseconds
     * @param {number} expiry - Lock expiry in seconds (prevents deadlocks)
     * @returns {Promise<string>} Lock identifier
     */
    async lock(key, timeout = 5000, expiry = 30) {
        if (!this.connected) {
            throw new Error('Redis not connected');
        }

        const lockKey = `lock:${key}`;
        const lockValue = `${Date.now()}-${Math.random()}`;
        const start = Date.now();

        while (Date.now() - start < timeout) {
            try {
                // Use SET with NX (only set if not exists) and EX (expiry)
                const result = await this.client.set(lockKey, lockValue, {
                    NX: true,
                    EX: expiry
                });

                if (result === 'OK') {
                    return lockValue;
                }

                // Wait before retrying
                await new Promise(resolve => setTimeout(resolve, 50));
            } catch (error) {
                console.error('Redis lock error:', error);
                throw error;
            }
        }

        throw new Error(`Lock timeout for key: ${key}`);
    }

    /**
     * Release a distributed lock
     * @param {string} key - Lock key
     * @param {string} lockValue - Lock identifier from lock()
     * @returns {Promise<boolean>} True if unlocked successfully
     */
    async unlock(key, lockValue) {
        if (!this.connected) {
            throw new Error('Redis not connected');
        }

        const lockKey = `lock:${key}`;

        // Lua script to atomically check and delete lock
        const luaScript = `
            if redis.call("get", KEYS[1]) == ARGV[1] then
                return redis.call("del", KEYS[1])
            else
                return 0
            end
        `;

        try {
            const result = await this.client.eval(luaScript, {
                keys: [lockKey],
                arguments: [lockValue]
            });

            return result === 1;
        } catch (error) {
            console.error('Redis unlock error:', error);
            return false;
        }
    }

    /**
     * Check if a lock exists
     * @param {string} key - Lock key
     * @returns {Promise<boolean>}
     */
    async isLocked(key) {
        if (!this.connected) {
            return false;
        }

        const lockKey = `lock:${key}`;
        try {
            const result = await this.client.exists(lockKey);
            return result === 1;
        } catch (error) {
            console.error('Redis isLocked error:', error);
            return false;
        }
    }

    /**
     * Get cache value
     * @param {string} key 
     * @returns {Promise<any>}
     */
    async get(key) {
        if (!this.connected) {
            return null;
        }

        try {
            const result = await this.client.get(key);
            return result ? JSON.parse(result) : null;
        } catch (error) {
            console.error('Redis get error:', error);
            return null;
        }
    }

    /**
     * Set cache value with expiry
     * @param {string} key 
     * @param {any} value 
     * @param {number} expiry - Expiry in seconds
     * @returns {Promise<boolean>}
     */
    async set(key, value, expiry = 3600) {
        if (!this.connected) {
            return false;
        }

        try {
            await this.client.set(key, JSON.stringify(value), {
                EX: expiry
            });
            return true;
        } catch (error) {
            console.error('Redis set error:', error);
            return false;
        }
    }

    /**
     * Delete cache key
     * @param {string} key 
     * @returns {Promise<boolean>}
     */
    async del(key) {
        if (!this.connected) {
            return false;
        }

        try {
            const result = await this.client.del(key);
            return result === 1;
        } catch (error) {
            console.error('Redis del error:', error);
            return false;
        }
    }

    /**
     * Increment counter
     * @param {string} key 
     * @param {number} increment 
     * @returns {Promise<number>}
     */
    async incr(key, increment = 1) {
        if (!this.connected) {
            return 0;
        }

        try {
            return await this.client.incrBy(key, increment);
        } catch (error) {
            console.error('Redis incr error:', error);
            return 0;
        }
    }

    async close() {
        if (this.client) {
            await this.client.disconnect();
            this.connected = false;
        }
    }
}

const redisLock = new RedisLock();

module.exports = redisLock;
