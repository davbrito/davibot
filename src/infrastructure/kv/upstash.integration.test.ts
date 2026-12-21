import { Redis } from "@upstash/redis";
import { createStorage } from "unstorage";
import upstashDriver from "unstorage/drivers/upstash";
import { describe, expect, it } from "vitest";

import { RaeCache } from "./rae-cache.ts";

const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const enabled = process.env.RUN_UPSTASH_INTEGRATION === "1" && Boolean(url && token);

/**
 * Optional check against a real Upstash database:
 *   RUN_UPSTASH_INTEGRATION=1 KV_REST_API_URL=... KV_REST_API_TOKEN=... pnpm test
 * Uses unique test prefixes so existing bot data is untouched.
 */
describe.skipIf(!enabled)("Upstash Redis integration", () => {
  it("persists through unstorage and replaces/clears RaeCache entries", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const redis = new Redis({ url: url!, token: token! });
    const storage = createStorage({
      driver: upstashDriver({ url: url!, token: token!, scanCount: 100 }),
    });
    const cache = new RaeCache(redis, `test:rae-cache:${suffix}`);
    const key = `test:kv:${suffix}`;

    try {
      const payload = { hello: "mundo", nested: [1, 2, 3] };
      await storage.setItem(key, payload, { ttl: 60 });
      expect(await storage.getItem(key)).toEqual(payload);
      expect(await storage.getKeys("test:kv:")).toContain(key);

      const html = `<html>${"ñ".repeat(40_000)}</html>`;
      await cache.set("integration", html);
      expect(await cache.get("integration")).toBe(html);

      const next = `<html>${"b".repeat(70_000)}</html>`;
      await cache.set("integration", next);
      expect(await cache.get("integration")).toBe(next);

      await cache.clearCache();
      expect(await cache.get("integration")).toBeUndefined();
    } finally {
      await storage.removeItem(key);
      await cache.clearCache().catch(() => {});
      await storage.dispose();
    }
  });
});
