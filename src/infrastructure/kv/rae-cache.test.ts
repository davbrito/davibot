import { describe, expect, it } from "vitest";

import { MemoryRedis } from "../../../test/memory-redis.ts";
import { RaeCache } from "./rae-cache.ts";

describe("RaeCache", () => {
  it("stores a full page in one key without a TTL", async () => {
    const redis = new MemoryRedis();
    const cache = new RaeCache(redis);
    const html = `<html>${"ñ".repeat(40_000)}</html>`;

    await cache.set("casa", html);

    expect(await cache.get("casa")).toBe(html);
    expect(redis.keys()).toHaveLength(1);
  });

  it("replaces a page in place", async () => {
    const redis = new MemoryRedis();
    const cache = new RaeCache(redis);

    await cache.set("casa", "old page");
    const next = `<html>${"a".repeat(80_000)}</html>`;
    await cache.set("casa", next);

    expect(await cache.get("casa")).toBe(next);
    expect(redis.keys()).toHaveLength(1);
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

    await cache.set("casa", "page");
    const [key] = redis.keys();
    await redis.set(key!, { html: "not-a-string" });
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
