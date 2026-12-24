import { http, HttpResponse } from "msw/http";
import { describe, expect, it, vi } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";
import { server } from "../../../test/mocks/node.ts";
import { UpstreamUnavailableError } from "../../errors.ts";
import { RaeRepository } from "./rae-html.repository.ts";

function createRepo() {
  const { db, raeCache, redis, storage } = createTestDatabase();
  return { db, raeCache, redis, storage, repo: new RaeRepository(db) };
}

function cacheKeys(redis: ReturnType<typeof createRepo>["redis"]) {
  return redis.keys().filter((key) => key.startsWith(`${RaeRepository.PREFIX}:`));
}

describe("RaeRepository", () => {
  it("classifies a RAE bot challenge", async () => {
    const { redis, repo, storage } = createRepo();
    server.use(
      http.get(
        "https://dle.rae.es/casa",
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
    server.use(http.get("https://dle.rae.es/casa", () => HttpResponse.error()));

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
    const { redis, repo, storage } = createRepo();
    const html = "<html>" + "a".repeat(70_000) + "</html>";
    let calls = 0;
    server.use(
      http.get("https://dle.rae.es/casa", () => {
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

      await repo.clearCache();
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
      http.get("https://dle.rae.es/hola", () => {
        calls++;
        return HttpResponse.html(html);
      }),
    );
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(redis, "get").mockRejectedValueOnce(new Error("redis down"));

    try {
      const result = await repo.getWordHtml("hola");
      expect(result.html).toBe(html);
      expect(calls).toBe(1);
      expect(consoleError).toHaveBeenCalledWith(
        "Failed to get cached word",
        expect.objectContaining({ word: "hola", error: "redis down" }),
      );
    } finally {
      consoleError.mockRestore();
      await storage.dispose();
    }
  });

  it("returns the live page when writing the cache fails", async () => {
    const { redis, repo, storage } = createRepo();
    const html = "<html>hola</html>";
    let calls = 0;
    server.use(
      http.get("https://dle.rae.es/hola", () => {
        calls++;
        return HttpResponse.html(html);
      }),
    );
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    redis.failNextSet = true;

    try {
      expect((await repo.getWordHtml("hola")).html).toBe(html);
      expect(consoleError).toHaveBeenCalledWith(
        "Failed to cache word",
        expect.objectContaining({ word: "hola", error: "Simulated write failure" }),
      );

      await repo.getWordHtml("hola");
      expect(calls).toBe(2);
    } finally {
      consoleError.mockRestore();
      await storage.dispose();
    }
  });
});
