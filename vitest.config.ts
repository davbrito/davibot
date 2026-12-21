import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "test/**/*.test.ts"],
    env: {
      AUTHOR: "test",
      BOT_TOKEN: "test",
      BOT_SECRET: "test",
      VERCEL: "1",
    },
  },
});
