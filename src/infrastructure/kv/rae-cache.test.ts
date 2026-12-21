import { describe, expect, it } from "vitest";

import { MemoryRedis } from "../../../test/memory-redis.ts";
import { RaeCache } from "./rae-cache.ts";

function pointerKey(word: string): string {
  return `rae-cache:${Buffer.from(word, "utf8").toString("base64url")}:pointer`;
}

describe("RaeCache", () => {
  it("stores and reassembles pages in 64 KiB chunks with a 24 h TTL", async () => {
    let now = 1_700_000_000_000;
    const redis = new MemoryRedis({ now: () => now });
    const cache = new RaeCache(redis);
    const html = `<html>${"ñ".repeat(40_000)}</html>`;

    await cache.set("casa", html);

    expect(await cache.get("casa")).toBe(html);

    const keys = redis.keys();
    const chunkKeys = keys.filter((key) => !key.endsWith(":pointer"));
    expect(keys).toContain(pointerKey("casa"));
    expect(chunkKeys.length).toBeGreaterThanOrEqual(2);
    for (const key of keys) {
      expect(redis.ttlSeconds(key)).toBe(86_400);
    }

    now += 86_400 * 1000 + 1;
    expect(await cache.get("casa")).toBeUndefined();
    expect(redis.keys()).toEqual([]);
  });

  it("replaces a page with a new version and removes old chunks", async () => {
    const redis = new MemoryRedis();
    const cache = new RaeCache(redis);

    await cache.set("casa", "old page");
    const oldChunkKeys = redis.keys().filter((key) => !key.endsWith(":pointer"));
    expect(oldChunkKeys.length).toBeGreaterThan(0);

    const next = `<html>${"a".repeat(80_000)}</html>`;
    await cache.set("casa", next);

    expect(await cache.get("casa")).toBe(next);
    const keys = redis.keys();
    for (const oldKey of oldChunkKeys) {
      expect(keys).not.toContain(oldKey);
    }
    expect(keys.filter((key) => !key.endsWith(":pointer")).length).toBeGreaterThanOrEqual(2);
    expect(redis.ttlSeconds(pointerKey("casa"))).toBe(86_400);
  });

  it("keeps the previous version readable if writing new chunks fails", async () => {
    const redis = new MemoryRedis();
    const cache = new RaeCache(redis);

    await cache.set("casa", "old page");
    redis.failNextPipeline = true;

    await expect(cache.set("casa", "new page")).rejects.toThrow("Simulated pipeline failure");
    expect(await cache.get("casa")).toBe("old page");
  });

  it("treats missing or malformed chunks and pointers as a cache miss", async () => {
    const redis = new MemoryRedis();
    const cache = new RaeCache(redis);

    await cache.set("casa", "hola mundo");
    const chunkKey = redis.keys().find((key) => !key.endsWith(":pointer"));
    expect(chunkKey).toBeDefined();
    await redis.unlink(chunkKey!);

    expect(await cache.get("casa")).toBeUndefined();

    await redis.set(pointerKey("casa"), "not-an-object");
    expect(await cache.get("casa")).toBeUndefined();
  });

  it("clears every cache key across scan pages and leaves other keys alone", async () => {
    const redis = new MemoryRedis({ scanPageSize: 2 });
    const cache = new RaeCache(redis);

    await redis.set("other:key", "keep me");
    await cache.set("hola", "hola");
    await cache.set("casa", "x".repeat(70_000));

    expect(redis.keys().length).toBeGreaterThan(3);

    await cache.clearCache();

    expect(redis.keys()).toEqual(["other:key"]);
  });
});
