import { createStorage } from "unstorage";
import { describe, expect, it } from "vitest";

import { createMemoryKv } from "../../../test/memory-kv.ts";
import { UpstreamUnavailableError } from "../../errors.ts";
import { DbContext } from "../kv/dbcontext.ts";
import { RaeRepository } from "./rae-html.repository.ts";

async function createRepo() {
  const kv = createMemoryKv();
  const storage = createStorage();
  const db = new DbContext(kv, storage);
  return { db, kv, storage, repo: new RaeRepository(db) };
}

function stubFetch(handler: () => Promise<Response>) {
  const original = globalThis.fetch;
  globalThis.fetch = handler as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

describe("RaeRepository", () => {
  it("classifies a RAE bot challenge", async () => {
    const { kv, repo, storage } = await createRepo();
    const restoreFetch = stubFetch(() =>
      Promise.resolve(
        new Response("blocked", {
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
    } finally {
      restoreFetch();
      await storage.dispose();
      kv.close();
    }
  });

  it("classifies a network failure", async () => {
    const { kv, repo, storage } = await createRepo();
    const restoreFetch = stubFetch(() => Promise.reject(new TypeError("network down")));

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
      restoreFetch();
      await storage.dispose();
      kv.close();
    }
  });

  it("caches RAE pages in 64 KiB chunks", async () => {
    const { kv, repo, storage } = await createRepo();
    const html = "<html>" + "a".repeat(70_000) + "</html>";
    let calls = 0;
    const restoreFetch = stubFetch(() => {
      calls++;
      return Promise.resolve(new Response(html, { status: 200 }));
    });

    try {
      const first = await repo.getWordHtml("casa");
      expect(first.html).toBe(html);
      expect(calls).toBe(1);

      const second = await repo.getWordHtml("casa");
      expect(second.html).toBe(html);
      expect(calls).toBe(1);

      let chunks = 0;
      for await (const _entry of kv.list({ prefix: ["rae-cache", "casa"] })) {
        chunks++;
      }
      expect(chunks).toBeGreaterThanOrEqual(2);

      await repo.clearCache();

      let remaining = 0;
      for await (const _entry of kv.list({ prefix: ["rae-cache"] })) {
        remaining++;
      }
      expect(remaining).toBe(0);
    } finally {
      restoreFetch();
      await storage.dispose();
      kv.close();
    }
  });
});
