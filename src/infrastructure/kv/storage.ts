import { Redis } from "@upstash/redis";
import { createStorage, type Storage } from "unstorage";
import upstashDriver from "unstorage/drivers/upstash";

import { RaeCache } from "./rae-cache.ts";

export interface RedisCredentials {
  url: string;
  token: string;
}

export function resolveRedisCredentials(): RedisCredentials | undefined {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return undefined;
  return { url, token };
}

function getRedisCredentials(): RedisCredentials {
  const credentials = resolveRedisCredentials();
  if (!credentials) {
    throw new Error(
      "Missing Upstash Redis credentials: set KV_REST_API_URL/KV_REST_API_TOKEN " +
        "(or UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN)",
    );
  }
  return credentials;
}

let redisClient: Redis | undefined;

/** Shared Upstash REST client for the RAE HTML cache. */
export function getRedis(): Redis {
  if (!redisClient) {
    redisClient = new Redis(getRedisCredentials());
  }
  return redisClient;
}

let raeCache: RaeCache | undefined;

/** Shared RAE cache wrapper around {@link getRedis}. */
export function getRaeCache(): RaeCache {
  return (raeCache ??= new RaeCache(getRedis()));
}

let storage: Storage | undefined;

/**
 * Shared unstorage instance backed by Upstash Redis for bot info, sessions,
 * admin IDs and xkcd subscriptions.
 */
export function getStorage(): Storage {
  if (!storage) {
    storage = createStorage({
      driver: upstashDriver({
        ...getRedisCredentials(),
        scanCount: 1000,
      }),
    });
  }
  return storage;
}

export async function* listKVPairs<Value>(
  kv: Storage,
  prefix: string,
): AsyncIterable<readonly [string, Value]> {
  for await (const name of await kv.getKeys(prefix)) {
    const value = await kv.getItem<Value>(name);
    if (value != null) {
      yield [name, value] as const;
    }
  }
}
