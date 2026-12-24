import { readFileSync } from "node:fs";

import { http, HttpResponse } from "msw/http";

function fixture(name: string): string {
  return readFileSync(new URL(`../fixtures/rae/${name}.html`, import.meta.url), "utf8");
}

const isBrowserRequest = (request: Request) => {
  const userAgent = request.headers.get("User-Agent") ?? "";
  return userAgent.includes("Mozilla/5.0");
};

export const handlers = [
  http.get("https://dle.rae.es/hola", () => HttpResponse.html(fixture("hola"))),
  http.get("https://dle.rae.es/gato", () => HttpResponse.html(fixture("gato"))),
  http.get("https://dle.rae.es/asdfgh", () => HttpResponse.html(fixture("asdfgh"))),
  http.get("https://dle.rae.es/casaa", () => HttpResponse.html(fixture("sugerencias"))),
  http.get("https://dle.rae.es/srv/keys", ({ request }) => {
    if (!isBrowserRequest(request)) {
      return new HttpResponse("blocked", { status: 403, statusText: "Forbidden" });
    }
    return HttpResponse.json(["casa|1", "casal|2", "casar|3"]);
  }),
];
