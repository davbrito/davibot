import { afterAll, afterEach, beforeAll } from "vitest";

import { server } from "./mocks/node.ts";

process.env.KV_REST_API_URL ??= "https://redis.test.invalid";
process.env.KV_REST_API_TOKEN ??= "test-token";

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
