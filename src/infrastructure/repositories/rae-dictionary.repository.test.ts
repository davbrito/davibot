import { describe, expect, it, vi } from "vitest";

import { searchDictionaryEntries } from "./rae-dictionary.repository.ts";

function stubFetch(handler: typeof fetch) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  return () => {
    globalThis.fetch = original;
  };
}

describe("searchDictionaryEntries", () => {
  it("requests RAE keys with browser headers and extracts words", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify(["casa|1", "casal|2", "casar|3"]), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const restoreFetch = stubFetch(fetchMock);

    try {
      const result = await searchDictionaryEntries("casa", 0, 2);

      expect(result).toEqual(["casa", "casal"]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("https://dle.rae.es/srv/keys?q=casa");
      expect(init?.headers).toMatchObject({
        "User-Agent": expect.stringContaining("Mozilla/5.0"),
      });
    } finally {
      restoreFetch();
    }
  });

  it("returns an empty list and logs when RAE rejects the request", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const restoreFetch = stubFetch(() =>
      Promise.resolve(new Response("challenge", { status: 403 })),
    );

    try {
      await expect(searchDictionaryEntries("casa")).resolves.toEqual([]);
      expect(consoleError).toHaveBeenCalledWith(
        "Failed to search RAE dictionary entries",
        expect.objectContaining({ query: "casa" }),
      );
    } finally {
      consoleError.mockRestore();
      restoreFetch();
    }
  });
});
