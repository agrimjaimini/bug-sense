/**
 * Redis caching service
 */

import { createClient, RedisClientType } from 'redis';
import { logger } from '../utils/logger';

class RedisService {
  private client: RedisClientType;
  private isConnected: boolean = false;

  constructor() {
    this.client = createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379',
      socket: {
        reconnectStrategy: (retries) => {
          if (retries > 10) {
            logger.error('Redis reconnection attempts exhausted');
            return new Error('Redis reconnection failed');
          }
          return Math.min(retries * 100, 3000);
        },
      },
    });

    this.client.on('error', (err) => logger.error('Redis error', err));
    this.client.on('connect', () => logger.info('Redis connecting...'));
    this.client.on('ready', () => {
      this.isConnected = true;
      logger.info('Redis connected and ready');
    });
    this.client.on('reconnecting', () => logger.warn('Redis reconnecting...'));
  }

  public async connect(): Promise<void> {
    if (!this.isConnected) {
      await this.client.connect();
    }
  }

  public async disconnect(): Promise<void> {
    await this.client.disconnect();
    this.isConnected = false;
    logger.info('Redis disconnected');
  }

  public async get<T = any>(key: string): Promise<T | null> {
    try {
      const value = await this.client.get(key);
      if (value) {
        return JSON.parse(value) as T;
      }
      return null;
    } catch (error) {
      logger.error('Redis GET error', { key, error });
      return null;
    }
  }

  public async set(key: string, value: any, ttlSeconds?: number): Promise<void> {
    try {
      const stringValue = JSON.stringify(value);
      if (ttlSeconds) {
        await this.client.setEx(key, ttlSeconds, stringValue);
      } else {
        await this.client.set(key, stringValue);
      }
      logger.debug('Redis SET', { key, ttl: ttlSeconds });
    } catch (error) {
      logger.error('Redis SET error', { key, error });
    }
  }

  public async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
      logger.debug('Redis DEL', { key });
    } catch (error) {
      logger.error('Redis DEL error', { key, error });
    }
  }

  public async exists(key: string): Promise<boolean> {
    try {
      const result = await this.client.exists(key);
      return result === 1;
    } catch (error) {
      logger.error('Redis EXISTS error', { key, error });
      return false;
    }
  }

  public async incr(key: string): Promise<number> {
    try {
      return await this.client.incr(key);
    } catch (error) {
      logger.error('Redis INCR error', { key, error });
      return 0;
    }
  }

  public async expire(key: string, seconds: number): Promise<void> {
    try {
      await this.client.expire(key, seconds);
    } catch (error) {
      logger.error('Redis EXPIRE error', { key, error });
    }
  }

  public async healthCheck(): Promise<boolean> {
    try {
      const pong = await this.client.ping();
      return pong === 'PONG';
    } catch (error) {
      logger.error('Redis health check failed', error);
      return false;
    }
  }

  public isRedisConnected(): boolean {
    return this.isConnected;
  }

  // Cache patterns
  public async cacheTicketPrediction(ticketId: string, prediction: any, ttl: number = 3600): Promise<void> {
    await this.set(`prediction:${ticketId}`, prediction, ttl);
  }

  public async getCachedPrediction(ticketId: string): Promise<any | null> {
    return await this.get(`prediction:${ticketId}`);
  }

  public async cacheTicket(ticketId: string, ticket: any, ttl: number = 600): Promise<void> {
    await this.set(`ticket:${ticketId}`, ticket, ttl);
  }

  public async getCachedTicket(ticketId: string): Promise<any | null> {
    return await this.get(`ticket:${ticketId}`);
  }

  public async invalidateTicketCache(ticketId: string): Promise<void> {
    await this.del(`ticket:${ticketId}`);
    await this.del(`prediction:${ticketId}`);
  }
}

export const redisService = new RedisService();
