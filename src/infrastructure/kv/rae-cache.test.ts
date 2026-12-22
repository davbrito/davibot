import { describe, expect, it } from "vitest";

import { MemoryRedis } from "../../../test/memory-redis.ts";
import { RaeCache } from "./rae-cache.ts";

function cacheKey(word: string): string {
  return `rae-cache:${Buffer.from(word, "utf8").toString("base64url")}`;
}

describe("RaeCache", () => {
  it("stores a full page in one key with a 24 h TTL", async () => {
    let now = 1_700_000_000_000;
    const redis = new MemoryRedis({ now: () => now });
    const cache = new RaeCache(redis);
    const html = `<html>${"ñ".repeat(40_000)}</html>`;

    await cache.set("casa", html);

    expect(await cache.get("casa")).toBe(html);
    expect(redis.keys()).toEqual([cacheKey("casa")]);
    expect(redis.ttlSeconds(cacheKey("casa"))).toBe(86_400);

    now += 86_400 * 1000 + 1;
    expect(await cache.get("casa")).toBeUndefined();
    expect(redis.keys()).toEqual([]);
  });

  it("replaces a page in place", async () => {
    const redis = new MemoryRedis();
    const cache = new RaeCache(redis);

    await cache.set("casa", "old page");
    const next = `<html>${"a".repeat(80_000)}</html>`;
    await cache.set("casa", next);

    expect(await cache.get("casa")).toBe(next);
    expect(redis.keys()).toEqual([cacheKey("casa")]);
    expect(redis.ttlSeconds(cacheKey("casa"))).toBe(86_400);
  });

  it("keeps the previous page readable when a write fails", async () => {
    const redis = new MemoryRedis();
    const cache = new RaeCache(redis);

    await cache.set("casa", "old page");
    redis.failNextSet = true;

    await expect(cache.set("casa", "new page")).rejects.toThrow("Simulated write failure");
    expect(await cache.get("casa")).toBe("old page");
  });

  it("treats missing or non-string values as a cache miss", async () => {
    const redis = new MemoryRedis();
    const cache = new RaeCache(redis);

    expect(await cache.get("casa")).toBeUndefined();

    await redis.set(cacheKey("casa"), { html: "not-a-string" });
    expect(await cache.get("casa")).toBeUndefined();
  });

  it("clears every cache key across scan pages and leaves other keys alone", async () => {
    const redis = new MemoryRedis({ scanPageSize: 2 });
    const cache = new RaeCache(redis);

    await redis.set("other:key", "keep me");
    await cache.set("hola", "hola");
    await cache.set("casa", "x".repeat(70_000));

    expect(redis.keys().length).toBe(3);

    await cache.clearCache();

    expect(redis.keys()).toEqual(["other:key"]);
  });
});
