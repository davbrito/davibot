import { RAE_BASE_URL } from "$application/services/rae.ts";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it, vi } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";
import { server } from "../../../test/mocks/node.ts";
import { UpstreamUnavailableError } from "../../errors.ts";
import { RAE_CACHE_PREFIX } from "../kv/keys.ts";

function createRepo() {
  const { db, redis, storage } = createTestDatabase();
  return { db, redis, storage, repo: db.rae };
}

function cacheKeys(redis: ReturnType<typeof createRepo>["redis"]) {
  return redis.keys().filter((key) => key.startsWith(`${RAE_CACHE_PREFIX}:`));
}

describe("RaeRepository", () => {
  it("classifies a RAE bot challenge", async () => {
    const { redis, repo, storage } = createRepo();
    server.use(
      http.get(
        `${RAE_BASE_URL}/casa`,
        () =>
          new HttpResponse("blocked", {
            status: 403,
            statusText: "Forbidden",
            headers: { "cf-mitigated": "challenge" },
          }),
      ),
    );

    try {
      let caught: unknown;
      try {
        await repo.getWordHtml("casa");
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(UpstreamUnavailableError);
      const error = caught as UpstreamUnavailableError;
      expect(error.status).toBe(403);
      expect(error.challenge).toBe(true);
      expect(cacheKeys(redis)).toEqual([]);
    } finally {
      await storage.dispose();
    }
  });

  it("classifies a network failure", async () => {
    const { repo, storage } = createRepo();
    server.use(http.get(`${RAE_BASE_URL}/casa`, () => HttpResponse.error()));

    try {
      let caught: unknown;
      try {
        await repo.getWordHtml("casa");
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(UpstreamUnavailableError);
      expect((caught as UpstreamUnavailableError).challenge).toBe(false);
    } finally {
      await storage.dispose();
    }
  });

  it("caches RAE pages in Redis and clears them", async () => {
    const { db, redis, repo, storage } = createRepo();
    const html = "<html>" + "a".repeat(70_000) + "</html>";
    let calls = 0;
    server.use(
      http.get(`${RAE_BASE_URL}/casa`, () => {
        calls++;
        return HttpResponse.html(html);
      }),
    );

    try {
      const first = await repo.getWordHtml("casa");
      expect(first.html).toBe(html);
      expect(calls).toBe(1);

      const second = await repo.getWordHtml("casa");
      expect(second.html).toBe(html);
      expect(calls).toBe(1);

      expect(cacheKeys(redis)).toHaveLength(1);

      await db.raeCache.clearCache();
      expect(cacheKeys(redis)).toEqual([]);

      const third = await repo.getWordHtml("casa");
      expect(third.html).toBe(html);
      expect(calls).toBe(2);
    } finally {
      await storage.dispose();
    }
  });

  it("falls back to RAE when reading the cache fails", async () => {
    const { redis, repo, storage } = createRepo();
    const html = "<html>hola</html>";
    let calls = 0;
    server.use(
      http.get(`${RAE_BASE_URL}/hola`, () => {
        calls++;
        return HttpResponse.html(html);
      }),
    );
    vi.spyOn(redis, "get").mockRejectedValueOnce(new Error("redis down"));

    try {
      const result = await repo.getWordHtml("hola");
      expect(result.html).toBe(html);
      expect(calls).toBe(1);
    } finally {
      await storage.dispose();
    }
  });

  it("returns the live page when writing the cache fails", async () => {
    const { redis, repo, storage } = createRepo();
    const html = "<html>hola</html>";
    let calls = 0;
    server.use(
      http.get(`${RAE_BASE_URL}/hola`, () => {
        calls++;
        return HttpResponse.html(html);
      }),
    );
    redis.failNextSet = true;

    try {
      expect((await repo.getWordHtml("hola")).html).toBe(html);

      await repo.getWordHtml("hola");
      expect(calls).toBe(2);
    } finally {
      await storage.dispose();
    }
  });
});
