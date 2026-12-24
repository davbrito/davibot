import { RAE_CACHE_PREFIX } from "./keys.ts";

const CACHE_TTL_SECONDS = 86_400;
const SCAN_COUNT = 1000;
const UNLINK_BATCH_SIZE = 500;

export interface RaeCacheRedis {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, options?: { ex: number }): Promise<unknown>;
  unlink(...keys: string[]): Promise<number>;
  scan(cursor: string, options: { match: string; count: number }): Promise<[string, string[]]>;
}

function wordId(word: string): string {
  return Buffer.from(word, "utf8").toString("base64url");
}

/**
 * RAE HTML cache on Upstash Redis.
 *
 * Redis values are large enough for full RAE pages, so each page is stored in
 * one key with a 24 h TTL. SET replaces the previous value atomically.
 */
export class RaeCache {
  constructor(
    private readonly redis: RaeCacheRedis,
    private readonly prefix = RAE_CACHE_PREFIX,
  ) {}

  #cacheKey(word: string): string {
    return `${this.prefix}:${wordId(word)}`;
  }

  async get(word: string): Promise<string | undefined> {
    const html = await this.redis.get<unknown>(this.#cacheKey(word));
    return typeof html === "string" ? html : undefined;
  }

  async set(word: string, html: string): Promise<void> {
    await this.redis.set(this.#cacheKey(word), html, { ex: CACHE_TTL_SECONDS });
  }

  async clearCache(): Promise<void> {
    const keys: string[] = [];
    let cursor = "0";

    do {
      const [nextCursor, batch] = await this.redis.scan(cursor, {
        match: `${this.prefix}:*`,
        count: SCAN_COUNT,
      });
      keys.push(...batch);
      cursor = String(nextCursor);
    } while (cursor !== "0");

    for (let index = 0; index < keys.length; index += UNLINK_BATCH_SIZE) {
      await this.redis.unlink(...keys.slice(index, index + UNLINK_BATCH_SIZE));
    }
  }
}
