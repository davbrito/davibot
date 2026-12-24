import path from "node:path";

import { defineConfig } from "vitest/config";

const root = import.meta.dirname;

export default defineConfig({
  resolve: {
    alias: {
      $apis: path.resolve(root, "apis.gen"),
      $manifest: path.resolve(root, "manifest.gen.ts"),
      $interfaces: path.resolve(root, "src/interfaces"),
      $infrastructure: path.resolve(root, "src/infrastructure"),
      $application: path.resolve(root, "src/application"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "test/**/*.test.ts"],
    setupFiles: ["./test/msw.setup.ts"],
    env: {
      AUTHOR: "test",
      BOT_TOKEN: "test",
      BOT_SECRET: "test",
      VERCEL: "1",
    },
  },
});
