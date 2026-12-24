import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { vercel: "src/vercel.ts" },
  outDir: "dist",
  format: "esm",
  platform: "node",
  target: "node22",
  dts: false,
  clean: true,
  fixedExtension: false,
  outExtensions: () => ({ js: ".js" }),
  deps: { neverBundle: true },
  outputOptions: { codeSplitting: false },
});
