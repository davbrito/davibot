import type { Kv } from "@deno/kv";
import type { StorageValue } from "unstorage";

import { RAE_CACHE_PREFIX } from "./keys.ts";

export const LEGACY_KV_EXPORT_FORMAT = "deno-kv-export-v1";

export interface LegacyKvExportEntry {
  key: unknown[];
  value: StorageValue;
}

export interface LegacyKvExportSummary {
  exported: number;
  skipped: number;
  byPrefix: Record<string, number>;
}

export interface LegacyKvExportDocument {
  format: typeof LEGACY_KV_EXPORT_FORMAT;
  exportedAt: string;
  entries: LegacyKvExportEntry[];
}

export type LegacyKvSource = Pick<Kv, "list">;

function assertJsonSafe(value: unknown, path: string): void {
  if (value === null) return;

  switch (typeof value) {
    case "string":
    case "boolean":
      return;
    case "number":
      if (!Number.isFinite(value)) {
        throw new Error(`Unsupported non-finite number at ${path}`);
      }
      return;
    case "bigint":
      throw new Error(`Unsupported bigint at ${path}; convert it before exporting`);
    case "undefined":
      throw new Error(`Unsupported undefined at ${path}`);
    case "object":
      break;
    default:
      throw new Error(`Unsupported ${typeof value} at ${path}`);
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => assertJsonSafe(item, `${path}[${index}]`));
    return;
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new Error(`Unsupported object type at ${path}; only plain JSON objects are supported`);
  }

  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    assertJsonSafe(item, `${path}.${key}`);
  }
}

function isRaeCacheKey(key: readonly unknown[]): boolean {
  return key[0] === RAE_CACHE_PREFIX;
}

/**
 * Reads all entries from a Deno KV database, excluding the disposable RAE HTML
 * cache, and validates that every key/value can round-trip through JSON for the
 * Upstash importer.
 */
export async function collectLegacyKvEntries(kv: LegacyKvSource): Promise<{
  entries: LegacyKvExportEntry[];
  summary: LegacyKvExportSummary;
}> {
  const entries: LegacyKvExportEntry[] = [];
  const byPrefix: Record<string, number> = {};
  let skipped = 0;

  for await (const entry of kv.list({ prefix: [] })) {
    if (!Array.isArray(entry.key) || entry.key.length === 0) {
      throw new Error("Deno KV entry is missing a non-empty key array");
    }

    if (isRaeCacheKey(entry.key)) {
      skipped++;
      continue;
    }

    assertJsonSafe([...entry.key], "key");
    assertJsonSafe(entry.value, "value");

    entries.push({ key: [...entry.key], value: entry.value as StorageValue });
    const prefix = String(entry.key[0]);
    byPrefix[prefix] = (byPrefix[prefix] ?? 0) + 1;
  }

  return {
    entries,
    summary: { exported: entries.length, skipped, byPrefix },
  };
}

export function createLegacyKvExport(
  entries: LegacyKvExportEntry[],
  exportedAt = new Date(),
): LegacyKvExportDocument {
  return {
    format: LEGACY_KV_EXPORT_FORMAT,
    exportedAt: exportedAt.toISOString(),
    entries,
  };
}
