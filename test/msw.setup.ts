import { afterAll, afterEach, beforeAll } from "vitest";

import { server } from "./mocks/node.ts";

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
