import { openKv } from "@deno/kv";
import { describe, expect, it } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";
import {
  collectLegacyKvEntries,
  createLegacyKvExport,
  LEGACY_KV_EXPORT_FORMAT,
  type LegacyKvExportEntry,
} from "./legacy-export.ts";
import { importLegacyKv } from "./legacy-import.ts";

describe("legacy Deno KV export", () => {
  it("exports JSON-safe entries and skips the RAE cache", async () => {
    const kv = await openKv("");

    try {
      await kv.set(["bot-info"], { id: 1, username: "bot" });
      await kv.set(["admin_chat_ids"], [111, 222]);
      await kv.set(["session", "abc"], { __d: { xkcdSubscription: true } });
      await kv.set(["xkcd_subscription", 123], true);
      await kv.set(["rae-cache", "hola"], "ignored");
      await kv.set(["rae-cache", "gato", 0], "ignored");

      const { entries, summary } = await collectLegacyKvEntries(kv);
      expect(summary).toEqual({
        exported: 4,
        skipped: 2,
        byPrefix: {
          "bot-info": 1,
          admin_chat_ids: 1,
          session: 1,
          xkcd_subscription: 1,
        },
      });
      expect(entries).toEqual([
        { key: ["admin_chat_ids"], value: [111, 222] },
        { key: ["bot-info"], value: { id: 1, username: "bot" } },
        { key: ["session", "abc"], value: { __d: { xkcdSubscription: true } } },
        { key: ["xkcd_subscription", 123], value: true },
      ]);

      const document = createLegacyKvExport(entries, new Date("2026-12-21T12:00:00.000Z"));
      expect(document.format).toBe(LEGACY_KV_EXPORT_FORMAT);
      expect(document.exportedAt).toBe("2026-12-21T12:00:00.000Z");
      expect(JSON.parse(JSON.stringify(document)).entries).toEqual(entries);
    } finally {
      kv.close();
    }
  });

  it("imports an export into Upstash-compatible storage", async () => {
    const kv = await openKv("");
    const { db, storage } = createTestDatabase();

    try {
      await kv.set(["bot-info"], { id: 1, username: "bot" });
      await kv.set(["admin_chat_ids"], [111, 222]);
      await kv.set(["xkcd_subscription", 123], true);
      await kv.set(["xkcd_subscription", "123"], false);
      await kv.set(["xkcd_subscription", 456], true);
      await kv.set(["rae-cache", "hola"], "ignored");

      const { entries } = await collectLegacyKvEntries(kv);
      const document = createLegacyKvExport(entries);
      const roundTripped = JSON.parse(JSON.stringify(document)) as {
        entries: LegacyKvExportEntry[];
      };

      const summary = await importLegacyKv(db, roundTripped.entries);
      expect(summary).toEqual({ imported: 4, skipped: 0, subscriptions: 2 });
      expect(await db.botInfo.get()).toEqual({ id: 1, username: "bot" });
      expect(await db.adminNotifier.getIds()).toEqual([111, 222]);

      const chatIds: number[] = [];
      for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
        chatIds.push(chatId);
      }
      expect(chatIds.sort((a, b) => a - b)).toEqual([123, 456]);
    } finally {
      kv.close();
      await storage.dispose();
    }
  });

  it("rejects values that cannot round-trip through JSON", async () => {
    const kv = await openKv("");

    try {
      await kv.set(["bin"], new Uint8Array([1, 2, 3]));
      await expect(collectLegacyKvEntries(kv)).rejects.toThrow(/Unsupported object type at value/);
    } finally {
      kv.close();
    }
  });
});
