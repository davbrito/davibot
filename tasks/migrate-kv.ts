import { readFile } from "node:fs/promises";

import { config } from "dotenv";

import { DbContext } from "../src/infrastructure/kv/dbcontext.ts";
import { LEGACY_KV_EXPORT_FORMAT } from "../src/infrastructure/kv/legacy-export.ts";
import { importLegacyKv, type LegacyKvEntry } from "../src/infrastructure/kv/legacy-import.ts";

config({ quiet: true });

const inputPath = process.argv[2];
if (!inputPath) {
  console.error("Usage: pnpm migrate-kv <deno-kv-export.json>");
  process.exit(1);
}

const parsed: unknown = JSON.parse(await readFile(inputPath, "utf8"));
let entries: unknown;

if (Array.isArray(parsed)) {
  entries = parsed;
} else if (parsed && typeof parsed === "object" && "entries" in parsed) {
  const document = parsed as { format?: unknown; entries?: unknown };
  if (document.format !== LEGACY_KV_EXPORT_FORMAT) {
    throw new Error(`Unsupported export format: expected ${LEGACY_KV_EXPORT_FORMAT}`);
  }
  entries = document.entries;
} else {
  entries = null;
}

if (!Array.isArray(entries)) {
  throw new Error(
    "Expected a JSON array of { key, value } entries or an object with an entries array",
  );
}

const db = await DbContext.connect();
try {
  const summary = await importLegacyKv(db, entries as LegacyKvEntry[]);
  console.log(
    `Imported ${summary.imported} key(s) (${summary.subscriptions} xkcd subscription key(s)); ` +
      `skipped ${summary.skipped} RAE cache entry(ies).`,
  );
} finally {
  await db.kv.dispose();
}

process.exit(0);
