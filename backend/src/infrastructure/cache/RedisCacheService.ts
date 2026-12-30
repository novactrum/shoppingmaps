import { Redis } from "ioredis";
import type { ICacheService } from "../../domain/interfaces/index.js";

/**
 * Non-blocking Redis cache adapter: fails open to PostgreSQL if Redis is unreachable.
 */
export class RedisCacheService implements ICacheService {
  private readonly client: Redis;

  constructor(redisUrl: string) {
    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      enableReadyCheck: true,
      lazyConnect: true,
      connectTimeout: 2_000,
      retryStrategy: (times) => Math.min(times * 250, 5_000),
    });
    this.client.on("error", () => undefined);
  }

  public async getJson<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.client.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  public async setJson(
    key: string,
    value: unknown,
    ttlSeconds: number
  ): Promise<void> {
    try {
      await this.client.set(key, JSON.stringify(value), "EX", ttlSeconds);
    } catch {
      /* Cache failures must never block read requests */
    }
  }

  public async deleteByPrefix(prefix: string): Promise<void> {
    try {
      let cursor = "0";
      do {
        const [nextCursor, keys] = await this.client.scan(
          cursor,
          "MATCH",
          `${prefix}*`,
          "COUNT",
          100
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
      } while (cursor !== "0");
    } catch {
      /* Non-blocking cache invalidation */
    }
  }

  public async ping(): Promise<boolean> {
    try {
      if (this.client.status === "ready") {
        return (await this.client.ping()) === "PONG";
      }
      if (this.client.status === "wait") {
        await this.client.connect();
        return (await this.client.ping()) === "PONG";
      }
      return false;
    } catch {
      return false;
    }
  }

  public async close(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }
}
