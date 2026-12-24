import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { openKv } from "@deno/kv";
import { config } from "dotenv";

import {
  collectLegacyKvEntries,
  createLegacyKvExport,
} from "../src/infrastructure/kv/legacy-export.ts";

config({ quiet: true });

const url = process.env.DENO_KV_URL;
if (!url) {
  console.error(
    "DENO_KV_URL is required (for example https://api.deno.com/v2/databases/<Database ID>/connect)",
  );
  process.exit(1);
}
if (!/^https?:\/\//.test(url)) {
  console.error("DENO_KV_URL must be a remote KV Connect URL");
  process.exit(1);
}

const accessToken = process.env.DENO_KV_ACCESS_TOKEN;
if (!accessToken) {
  console.error("DENO_KV_ACCESS_TOKEN is required to connect to Deno Deploy KV");
  process.exit(1);
}

const outputPath = path.resolve(process.argv[2] ?? "deno-kv-export.json");

const kv = await openKv(url, { accessToken });
try {
  const { entries, summary } = await collectLegacyKvEntries(kv);
  const payload = createLegacyKvExport(entries);

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });

  const prefixCounts = Object.entries(summary.byPrefix)
    .map(([prefix, count]) => `${prefix}=${count}`)
    .join(", ");
  console.log(
    `Exported ${summary.exported} entry(ies) to ${outputPath}` +
      (prefixCounts ? ` (${prefixCounts})` : "") +
      `; skipped ${summary.skipped} RAE cache entry(ies).`,
  );
} finally {
  kv.close();
}

process.exit(0);
