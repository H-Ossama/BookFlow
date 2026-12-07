import Redis from 'ioredis';
import dotenv from 'dotenv';
dotenv.config();

const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const CONNECT_TIMEOUT_MS = 1500;

export const redis = new Redis(redisUrl, {
  lazyConnect: true,
  connectTimeout: CONNECT_TIMEOUT_MS,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false, // Fail fast instead of queuing forever when Redis is down
  retryStrategy: () => null, // Never retry indefinitely
});

let available = false;

redis.on('connect', () => {
  console.log('Redis connected successfully');
});

redis.on('ready', () => {
  available = true;
});

redis.on('end', () => {
  available = false;
});

redis.on('error', (err) => {
  available = false;
  console.warn('Redis error:', err.message || (err as NodeJS.ErrnoException).code || 'connection failed');
});

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Redis timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function isRedisAvailable(): boolean {
  return available;
}

// Attempt a single bounded connection. Returns false (instead of hanging) when Redis is unavailable.
export async function initRedis(): Promise<boolean> {
  if (available) return true;

  try {
    await withTimeout(redis.connect(), CONNECT_TIMEOUT_MS + 500);
    await withTimeout(redis.ping(), CONNECT_TIMEOUT_MS);
    available = true;
    return true;
  } catch (error) {
    available = false;
    console.warn('⚠️ Redis connection failed:', (error as Error).message);
    console.warn('   Refresh-token revocation and password-reset links require Redis.');
    redis.disconnect();
    return false;
  }
}

export async function setRedisKey(key: string, ttlSeconds: number, value: string): Promise<boolean> {
  if (!available) return false;
  try {
    await redis.setex(key, ttlSeconds, value);
    return true;
  } catch (error) {
    available = false;
    console.warn('⚠️ Redis set failed; continuing without it:', (error as Error).message);
    return false;
  }
}

export async function getRedisKey(key: string): Promise<string | null> {
  if (!available) return null;
  try {
    return await redis.get(key);
  } catch (error) {
    available = false;
    console.warn('⚠️ Redis get failed; continuing without it:', (error as Error).message);
    return null;
  }
}

export async function deleteRedisKey(key: string): Promise<void> {
  if (!available) return;
  try {
    await redis.del(key);
  } catch (error) {
    available = false;
    console.warn('⚠️ Redis delete failed; continuing without it:', (error as Error).message);
  }
}
