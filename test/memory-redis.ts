import type { RaeCachePipeline, RaeCacheRedis } from "../src/infrastructure/kv/rae-cache.ts";

interface StoredEntry {
  raw: string;
  expiresAt?: number;
}

interface MemoryRedisOptions {
  now?: () => number;
  scanPageSize?: number;
}

function serialize(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value === null) return "null";
  return JSON.stringify(value);
}

function deserialize(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function matchesPattern(pattern: string, key: string): boolean {
  if (!pattern || pattern === "*") return true;
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`).test(key);
}

/**
 * Minimal in-memory stand-in for the Upstash Redis client surface used by
 * `RaeCache` and tests. It follows the SDK's default JSON serialization and
 * supports TTLs, scans with cursors and failing writes.
 */
export class MemoryRedis implements RaeCacheRedis {
  readonly #entries = new Map<string, StoredEntry>();
  readonly #now: () => number;
  readonly #scanPageSize?: number;
  failNextPipeline = false;

  constructor(options: MemoryRedisOptions = {}) {
    this.#now = options.now ?? Date.now;
    this.#scanPageSize = options.scanPageSize;
  }

  #read(key: string): StoredEntry | undefined {
    const entry = this.#entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== undefined && entry.expiresAt <= this.#now()) {
      this.#entries.delete(key);
      return undefined;
    }
    return entry;
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = this.#read(key);
    return entry ? (deserialize(entry.raw) as T) : null;
  }

  async set<T>(key: string, value: T, options?: { ex: number }): Promise<"OK"> {
    this.#entries.set(key, {
      raw: serialize(value),
      expiresAt: options?.ex !== undefined ? this.#now() + options.ex * 1000 : undefined,
    });
    return "OK";
  }

  async mget<T extends unknown[]>(...keys: string[]): Promise<T> {
    return keys.map((key) => {
      const entry = this.#read(key);
      return entry ? deserialize(entry.raw) : null;
    }) as T;
  }

  async unlink(...keys: string[]): Promise<number> {
    let removed = 0;
    for (const key of keys) {
      if (this.#read(key)) {
        this.#entries.delete(key);
        removed++;
      }
    }
    return removed;
  }

  async scan(
    cursor: string,
    options: { match: string; count: number },
  ): Promise<[string, string[]]> {
    const keys = [...this.#entries.keys()]
      .filter((key) => this.#read(key) !== undefined)
      .filter((key) => matchesPattern(options.match, key))
      .sort();
    const start = Number.parseInt(cursor, 10) || 0;
    const size = this.#scanPageSize ?? options.count;
    const page = keys.slice(start, start + size);
    const next = start + page.length;
    return [next >= keys.length ? "0" : String(next), page];
  }

  pipeline(): RaeCachePipeline {
    return createMemoryPipeline(this);
  }

  keys(): string[] {
    return [...this.#entries.keys()].filter((key) => this.#read(key) !== undefined).sort();
  }

  ttlSeconds(key: string): number | undefined {
    const entry = this.#read(key);
    if (!entry) return undefined;
    if (entry.expiresAt === undefined) return -1;
    return Math.ceil((entry.expiresAt - this.#now()) / 1000);
  }
}

function createMemoryPipeline(redis: MemoryRedis): RaeCachePipeline {
  const operations: Array<{ key: string; value: unknown; options?: { ex: number } }> = [];
  const pipeline: RaeCachePipeline = {
    set(key, value, options) {
      operations.push({ key, value, options });
      return pipeline;
    },
    async exec() {
      if (redis.failNextPipeline) {
        redis.failNextPipeline = false;
        throw new Error("Simulated pipeline failure");
      }
      for (const operation of operations) {
        await redis.set(operation.key, operation.value, operation.options);
      }
      return operations.map(() => "OK");
    },
  };
  return pipeline;
}
