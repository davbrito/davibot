import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { server } from "../../../test/msw.ts";
import { searchDictionaryEntries } from "./rae-dictionary.repository.ts";

describe("searchDictionaryEntries", () => {
  it("requests RAE keys with browser headers and extracts words", async () => {
    let request: Request | undefined;
    server.use(
      http.get("https://dle.rae.es/srv/keys", ({ request: req }) => {
        request = req;
        return HttpResponse.json(["casa|1", "casal|2", "casar|3"]);
      }),
    );

    const result = await searchDictionaryEntries("casa", 0, 2);

    expect(result).toEqual(["casa", "casal"]);
    expect(request).toBeDefined();
    expect(request?.url).toBe("https://dle.rae.es/srv/keys?q=casa");
    expect(request?.headers.get("User-Agent")).toContain("Mozilla/5.0");
  });

  it("returns an empty list and logs when RAE rejects the request", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.get("https://dle.rae.es/srv/keys", () => new HttpResponse("challenge", { status: 403 })),
    );

    try {
      await expect(searchDictionaryEntries("casa")).resolves.toEqual([]);
      expect(consoleError).toHaveBeenCalledWith(
        "Failed to search RAE dictionary entries",
        expect.objectContaining({ query: "casa" }),
      );
    } finally {
      consoleError.mockRestore();
    }
  });
});
