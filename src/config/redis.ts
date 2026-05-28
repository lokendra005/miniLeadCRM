/**
 * Redis client configuration.
 *
 * The Redis connection is OPTIONAL — the application degrades gracefully if
 * Redis is unavailable. Any cache operation that fails will be caught and
 * logged as a warning; the request continues without caching.
 *
 * This means you can run the app locally without Redis and still have all
 * business logic work correctly.
 */

import Redis from 'ioredis';
import { env } from './env';
import { logger } from '../utils/logger';

let redisClient: Redis | null = null;

/**
 * Returns the singleton Redis client, or null if Redis is not configured
 * or the connection has failed.
 */
export function getRedisClient(): Redis | null {
  if (!env.REDIS_URL) {
    return null;
  }

  if (redisClient) {
    return redisClient;
  }

  const client = new Redis(env.REDIS_URL, {
    // Disable automatic reconnect retries to avoid flooding logs when Redis
    // is intentionally absent. The cache layer handles null gracefully.
    maxRetriesPerRequest: 1,
    lazyConnect: true,
    connectTimeout: 2000,
  });

  client.on('connect', () => {
    logger.info('Redis connected');
  });

  client.on('error', (err: Error) => {
    logger.warn({ err }, 'Redis connection error — cache disabled');
    // Do not throw: this keeps the app running without cache
  });

  client.on('close', () => {
    logger.warn('Redis connection closed');
  });

  redisClient = client;
  return redisClient;
}

/**
 * Attempt to connect eagerly so we know early if Redis is reachable.
 * Failures are swallowed — the app continues without cache.
 */
export async function connectRedis(): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    await client.connect();
  } catch {
    logger.warn('Redis unavailable — continuing without cache');
    redisClient = null;
  }
}
