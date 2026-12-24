import { http, HttpResponse } from "msw/http";
import { describe, expect, it, vi } from "vitest";

import { server } from "../../../test/mocks/node.ts";
import { searchDictionaryEntries } from "./rae-dictionary.repository.ts";

describe("searchDictionaryEntries", () => {
  it("extracts words from RAE keys", async () => {
    await expect(searchDictionaryEntries("casa", 0, 2)).resolves.toEqual(["casa", "casal"]);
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
