import { randomUUID } from "node:crypto";

const DEFAULT_PREFIX = "rae-cache";
const CHUNK_SIZE = 65_536;
const CHUNK_PREFIX = "b64:";
const CACHE_TTL_SECONDS = 86_400;
const SCAN_COUNT = 1000;
const UNLINK_BATCH_SIZE = 500;

interface RaeCachePointer {
  version: string;
  chunks: number;
  length: number;
}

export interface RaeCachePipeline {
  set<T>(key: string, value: T, options?: { ex: number }): unknown;
  exec(): Promise<unknown>;
}

export interface RaeCacheRedis {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, options?: { ex: number }): Promise<unknown>;
  mget<T extends unknown[]>(...keys: string[]): Promise<T>;
  unlink(...keys: string[]): Promise<number>;
  scan(cursor: string, options: { match: string; count: number }): Promise<[string, string[]]>;
  pipeline(): RaeCachePipeline;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function wordId(word: string): string {
  return Buffer.from(word, "utf8").toString("base64url");
}

function isPointer(value: unknown): value is RaeCachePointer {
  if (!value || typeof value !== "object") return false;
  const pointer = value as Partial<RaeCachePointer>;
  return (
    typeof pointer.version === "string" &&
    Number.isInteger(pointer.chunks) &&
    (pointer.chunks ?? 0) > 0 &&
    Number.isInteger(pointer.length) &&
    (pointer.length ?? -1) >= 0
  );
}

/**
 * RAE HTML cache on Upstash Redis.
 *
 * Each page is split into 64 KiB chunks written under a unique version, then
 * the pointer for the word is replaced. A failed write never corrupts the
 * previously cached version; old chunks are removed after the swap and
 * everything expires after 24 hours.
 */
export class RaeCache {
  constructor(
    private readonly redis: RaeCacheRedis,
    private readonly prefix = DEFAULT_PREFIX,
  ) {}

  #pointerKey(word: string): string {
    return `${this.prefix}:${wordId(word)}:pointer`;
  }

  #chunkKey(word: string, version: string, index: number): string {
    return `${this.prefix}:${wordId(word)}:${version}:${index}`;
  }

  async get(word: string): Promise<string | undefined> {
    const pointer = await this.redis.get<unknown>(this.#pointerKey(word));
    if (!isPointer(pointer)) return undefined;

    const keys = Array.from({ length: pointer.chunks }, (_, index) =>
      this.#chunkKey(word, pointer.version, index),
    );
    const chunks = await this.redis.mget<(string | null)[]>(...keys);

    if (chunks.length !== keys.length) return undefined;

    const encoded: string[] = [];
    for (const chunk of chunks) {
      if (typeof chunk !== "string" || !chunk.startsWith(CHUNK_PREFIX)) {
        return undefined;
      }
      encoded.push(chunk.slice(CHUNK_PREFIX.length));
    }

    const bytes = Buffer.concat(encoded.map((chunk) => Buffer.from(chunk, "base64")));
    if (bytes.byteLength !== pointer.length) return undefined;

    return bytes.toString("utf8");
  }

  async set(word: string, html: string): Promise<void> {
    const pointerKey = this.#pointerKey(word);
    const previous = await this.redis.get<unknown>(pointerKey);

    const version = randomUUID();
    const bytes = Buffer.from(html, "utf8");
    const chunkCount = Math.max(1, Math.ceil(bytes.byteLength / CHUNK_SIZE));
    const chunks = Array.from(
      { length: chunkCount },
      (_, index) =>
        CHUNK_PREFIX +
        bytes.subarray(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE).toString("base64"),
    );

    const pipeline = this.redis.pipeline();
    chunks.forEach((chunk, index) => {
      pipeline.set(this.#chunkKey(word, version, index), chunk, {
        ex: CACHE_TTL_SECONDS,
      });
    });
    await pipeline.exec();

    const pointer: RaeCachePointer = {
      version,
      chunks: chunks.length,
      length: bytes.byteLength,
    };
    await this.redis.set(pointerKey, pointer, { ex: CACHE_TTL_SECONDS });

    if (isPointer(previous) && previous.version !== version) {
      const oldKeys = Array.from({ length: previous.chunks }, (_, index) =>
        this.#chunkKey(word, previous.version, index),
      );
      try {
        await this.#unlinkInBatches(oldKeys);
      } catch (error) {
        console.warn("Failed to remove old RAE cache chunks", {
          word,
          version: previous.version,
          error: errorMessage(error),
        });
      }
    }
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

    await this.#unlinkInBatches(keys);
  }

  async #unlinkInBatches(keys: string[]): Promise<void> {
    for (let index = 0; index < keys.length; index += UNLINK_BATCH_SIZE) {
      await this.redis.unlink(...keys.slice(index, index + UNLINK_BATCH_SIZE));
    }
  }
}
