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

function requireRedisCredentials(): RedisCredentials {
  const credentials = resolveRedisCredentials();
  if (!credentials) {
    throw new Error(
      "Missing Upstash Redis credentials: set KV_REST_API_URL/KV_REST_API_TOKEN " +
        "(or UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN)",
    );
  }
  return credentials;
}

const credentials = requireRedisCredentials();

/** Shared RAE HTML cache on Upstash Redis. */
export const raeCache = new RaeCache(new Redis(credentials));

/**
 * Shared unstorage instance backed by Upstash Redis for bot info, sessions,
 * admin IDs and xkcd subscriptions.
 */
export const storage: Storage = createStorage({
  driver: upstashDriver({
    ...credentials,
    scanCount: 1000,
  }),
});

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
