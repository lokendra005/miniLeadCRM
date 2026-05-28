/**
 * Cache service — Redis-backed with graceful fallback.
 *
 * Strategy: Read-through cache for individual lead lookups.
 *   1. On GET /leads/:id — try Redis first; on miss, fetch from DB and populate.
 *   2. On PUT/DELETE/PATCH status — delete the cache key (invalidation).
 *
 * If Redis is unavailable (null client) or any operation throws, the error
 * is logged as a warning and the operation silently returns null/undefined.
 * The rest of the application is completely unaffected.
 *
 * Cache keys:
 *   lead:{id}  — single lead record (TTL from env.CACHE_TTL, default 5 min)
 */

import { getRedisClient } from '../config/redis';
import { env } from '../config/env';
import { logger } from '../utils/logger';

export class CacheService {
  private readonly ttl: number;

  constructor() {
    this.ttl = env.CACHE_TTL;
  }

  private get client() {
    return getRedisClient();
  }

  /**
   * Retrieve a cached value by key.
   * Returns null on miss, Redis error, or if Redis is not configured.
   */
  async get<T>(key: string): Promise<T | null> {
    const client = this.client;
    if (!client) return null;

    try {
      const raw = await client.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (err) {
      logger.warn({ err, key }, 'Cache GET failed — serving from DB');
      return null;
    }
  }

  /**
   * Store a value with an optional TTL (defaults to env.CACHE_TTL).
   * Silently no-ops if Redis is unavailable.
   */
  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    const client = this.client;
    if (!client) return;

    try {
      await client.set(key, JSON.stringify(value), 'EX', ttl ?? this.ttl);
    } catch (err) {
      logger.warn({ err, key }, 'Cache SET failed');
    }
  }

  /**
   * Delete a specific cache key.
   * Used for cache invalidation on update, delete, and status transition.
   */
  async del(key: string): Promise<void> {
    const client = this.client;
    if (!client) return;

    try {
      await client.del(key);
    } catch (err) {
      logger.warn({ err, key }, 'Cache DEL failed');
    }
  }

  // ─── Key Builders ──────────────────────────────────────────────────────────

  /** Cache key for a single lead by ID. */
  leadKey(id: string): string {
    return `lead:${id}`;
  }
}

// Export a singleton instance
export const cacheService = new CacheService();
