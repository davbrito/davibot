import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";

import { server } from "../../../test/mocks/node.ts";
import { XkcdRepository } from "./xkcd.repository.ts";

describe("XkcdRepository", () => {
  it("returns only the domain comic fields", async () => {
    server.use(
      http.get("https://xkcd.com/info.0.json", () =>
        HttpResponse.json({
          num: 7,
          title: "Example",
          alt: "Alt text",
          img: "https://example.com/7.png",
          year: "2026",
          month: "12",
          day: "23",
          transcript: "ignored",
        }),
      ),
    );

    await expect(new XkcdRepository().getCurrent()).resolves.toEqual({
      num: 7,
      title: "Example",
      alt: "Alt text",
      img: "https://example.com/7.png",
      year: "2026",
      month: "12",
      day: "23",
    });
  });

  it("reports API errors", async () => {
    server.use(
      http.get(
        "https://xkcd.com/info.0.json",
        () => new HttpResponse(null, { status: 503, statusText: "Service Unavailable" }),
      ),
    );

    await expect(new XkcdRepository().getCurrent()).rejects.toThrow(
      /Failed to retrieve XKCD comic/,
    );
  });

  it("follows the random comic redirect", async () => {
    server.use(
      http.get(
        "https://c.xkcd.com/random/comic/",
        () =>
          new HttpResponse(null, {
            status: 302,
            headers: { Location: "https://xkcd.com/42/" },
          }),
      ),
      http.get("https://xkcd.com/42/info.0.json", () =>
        HttpResponse.json({ num: 42, title: "Random" }),
      ),
    );

    await expect(new XkcdRepository().getRandom()).resolves.toMatchObject({ num: 42 });
  });

  it("rejects random comics with a missing redirect target", async () => {
    server.use(
      http.get("https://c.xkcd.com/random/comic/", () => new HttpResponse(null, { status: 302 })),
    );

    await expect(new XkcdRepository().getRandom()).rejects.toThrow(
      "Could not get random xkcd comic",
    );
  });
});
