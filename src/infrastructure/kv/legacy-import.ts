import destr from "destr";
import type { StorageValue } from "unstorage";

import type { DbContext } from "./dbcontext.ts";

const RAE_CACHE_PREFIX = "rae-cache";
const XKCD_SUBSCRIPTION_PREFIX = "xkcd_subscription:";

export interface LegacyKvEntry {
  key: readonly unknown[];
  value: StorageValue;
}

export interface LegacyImportSummary {
  imported: number;
  skipped: number;
  subscriptions: number;
}

function legacyKeyPart(part: unknown): string {
  if (typeof part === "string" || typeof part === "number" || typeof part === "bigint") {
    return String(part);
  }
  throw new Error(`Unsupported legacy Deno KV key part: ${String(part)}`);
}

/**
 * Converts a Deno KV key array into an unstorage key string. RAE HTML cache
 * entries have a 24 h TTL and are intentionally skipped during imports.
 */
export function normalizeLegacyKey(key: readonly unknown[]): string | null {
  if (!key.length) {
    throw new Error("Legacy Deno KV key must not be empty");
  }
  if (key[0] === RAE_CACHE_PREFIX) return null;

  return key.map(legacyKeyPart).join(":");
}

function xkcdChatId(key: readonly unknown[]): number | undefined {
  if (key[0] !== "xkcd_subscription" || key.length !== 2) return undefined;
  const raw = legacyKeyPart(key[1]);
  if (!/^-?\d+$/.test(raw)) return undefined;
  const chatId = Number(raw);
  return Number.isSafeInteger(chatId) ? chatId : undefined;
}

/**
 * Imports entries exported from production Deno KV into Upstash through the
 * shared unstorage driver. Legacy numeric xkcd subscription keys are merged
 * into `xkcd_subscription:<chatId>` preserving an existing subscription, so
 * running the import more than once is idempotent.
 */
export async function importLegacyKv(
  db: DbContext,
  entries: Iterable<LegacyKvEntry>,
): Promise<LegacyImportSummary> {
  const values = new Map<string, StorageValue>();
  const subscriptions = new Map<number, boolean>();
  let skipped = 0;

  for (const entry of entries) {
    if (!Array.isArray(entry.key)) {
      throw new Error("Legacy Deno KV entry is missing a key array");
    }

    // unstorage stringifies values before passing them to the Deno KV driver
    // and parses them with `destr` on read. Decode strings exported from Deno
    // KV so the Upstash driver receives the original logical value.
    const value = typeof entry.value === "string" ? destr(entry.value) : entry.value;

    const chatId = xkcdChatId(entry.key);
    if (chatId !== undefined) {
      subscriptions.set(chatId, Boolean(subscriptions.get(chatId)) || Boolean(value));
      continue;
    }

    const key = normalizeLegacyKey(entry.key);
    if (key === null) {
      skipped++;
      continue;
    }
    values.set(key, value as StorageValue);
  }

  for (const [key, value] of values) {
    await db.kv.setItem(key, value);
  }

  for (const [chatId, value] of subscriptions) {
    const key = `${XKCD_SUBSCRIPTION_PREFIX}${chatId}`;
    const existing = await db.kv.getItem<boolean>(key);
    await db.kv.setItem(key, Boolean(existing) || value);
  }

  return {
    imported: values.size + subscriptions.size,
    skipped,
    subscriptions: subscriptions.size,
  };
}
