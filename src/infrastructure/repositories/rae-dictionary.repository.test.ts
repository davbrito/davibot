import { RAE_BASE_URL } from "$application/services/rae.ts";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";

import { server } from "../../../test/mocks/node.ts";
import { UpstreamUnavailableError } from "../../errors.ts";
import { searchDictionaryEntries } from "./rae-dictionary.repository.ts";

describe("searchDictionaryEntries", () => {
  it("extracts words from RAE keys with pagination", async () => {
    await expect(searchDictionaryEntries("casa", 0, 2)).resolves.toEqual(["casa", "casal"]);
    await expect(searchDictionaryEntries("casa", 1, 1)).resolves.toEqual(["casal"]);
  });

  it("classifies RAE rejection as an upstream outage", async () => {
    server.use(
      http.get(
        `${RAE_BASE_URL}/srv/keys`,
        () =>
          new HttpResponse("challenge", {
            status: 403,
            headers: { "cf-mitigated": "challenge" },
          }),
      ),
    );

    let caught: unknown;
    try {
      await searchDictionaryEntries("casa");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(UpstreamUnavailableError);
    expect((caught as UpstreamUnavailableError).challenge).toBe(true);
  });
});
