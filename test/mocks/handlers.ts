import { readFileSync } from "node:fs";

import { http, HttpResponse } from "msw/http";

import { RAE_BASE_URL } from "../../src/application/services/rae.ts";
import { RAE_USER_AGENT } from "../../src/infrastructure/repositories/rae-web.ts";

function fixture(name: string): string {
  return readFileSync(new URL(`../fixtures/rae/${name}.html`, import.meta.url), "utf8");
}

const isBrowserRequest = (request: Request) => {
  return request.headers.get("User-Agent") === RAE_USER_AGENT;
};

export const handlers = [
  http.get(`${RAE_BASE_URL}/hola`, () => HttpResponse.html(fixture("hola"))),
  http.get(`${RAE_BASE_URL}/gato`, () => HttpResponse.html(fixture("gato"))),
  http.get(`${RAE_BASE_URL}/asdfgh`, () => HttpResponse.html(fixture("asdfgh"))),
  http.get(`${RAE_BASE_URL}/casaa`, () => HttpResponse.html(fixture("sugerencias"))),
  http.get(`${RAE_BASE_URL}/srv/keys`, ({ request }) => {
    if (!isBrowserRequest(request)) {
      return new HttpResponse("blocked", { status: 403, statusText: "Forbidden" });
    }
    return HttpResponse.json(["casa|1", "casal|2", "casar|3"]);
  }),
];
