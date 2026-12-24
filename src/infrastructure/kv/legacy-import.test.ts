import { describe, expect, it } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";
import { RAE_CACHE_PREFIX } from "./keys.ts";
import { importLegacyKv } from "./legacy-import.ts";

describe("legacy Deno KV import", () => {
  it("decodes unstorage-stringified values from Deno KV exports", async () => {
    const { db, storage } = createTestDatabase();

    try {
      const entries = [
        { key: ["admin_chat_ids"], value: "[111,222]" },
        { key: ["bot-info"], value: JSON.stringify({ id: 1, username: "bot" }) },
        { key: ["session", "abc"], value: JSON.stringify({ __d: { xkcdSubscription: true } }) },
        { key: ["xkcd_subscription", 123], value: "true" },
        { key: ["xkcd_subscription", 456], value: "false" },
        { key: ["rae-cache", "hola", 0], value: "ignored" },
      ] satisfies readonly { key: readonly unknown[]; value: unknown }[];

      const summary = await importLegacyKv(
        db,
        entries as unknown as Parameters<typeof importLegacyKv>[1],
      );
      expect(summary).toEqual({ imported: 5, skipped: 1, subscriptions: 2 });
      expect(await db.adminNotifier.getIds()).toEqual([111, 222]);
      expect(await db.botInfo.get()).toEqual({ id: 1, username: "bot" });
      expect((await db.session.getSessionRaw("abc"))?.__d).toEqual({ xkcdSubscription: true });

      const subscribed: number[] = [];
      for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
        subscribed.push(chatId);
      }
      expect(subscribed).toEqual([123]);
    } finally {
      await storage.dispose();
    }
  });

  it("imports entries idempotently and merges legacy numeric subscriptions", async () => {
    const { db, storage } = createTestDatabase();

    try {
      await db.xkcdSubscription.setSubscription(456, true);

      const entries = [
        { key: ["bot-info"], value: { id: 1, username: "bot" } },
        { key: ["admin_chat_ids"], value: [111, 222] },
        { key: ["session", "abc"], value: { __d: { hiRequestId: 3, xkcdSubscription: true } } },
        { key: ["xkcd_subscription", 123], value: true },
        { key: ["xkcd_subscription", "123"], value: false },
        { key: ["xkcd_subscription", 456], value: false },
        { key: ["rae-cache", "hola", 0], value: "ignored" },
      ];

      const summary = await importLegacyKv(db, entries);
      expect(summary).toEqual({ imported: 5, skipped: 1, subscriptions: 2 });
      expect((await db.kv.getKeys()).some((key) => key.startsWith(RAE_CACHE_PREFIX))).toBe(false);

      expect(await db.botInfo.get()).toEqual({ id: 1, username: "bot" });
      expect(await db.adminNotifier.getIds()).toEqual([111, 222]);
      expect((await db.session.getSessionRaw("abc"))?.__d).toEqual({
        hiRequestId: 3,
        xkcdSubscription: true,
      });
      expect(await db.xkcdSubscription.getSubscription(123)).toBe(true);
      expect(await db.xkcdSubscription.getSubscription(456)).toBe(true);

      const subscribed: number[] = [];
      for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
        subscribed.push(chatId);
      }
      expect(subscribed.sort((a, b) => a - b)).toEqual([123, 456]);

      expect(await importLegacyKv(db, entries)).toEqual(summary);
      expect(await db.xkcdSubscription.getSubscription(123)).toBe(true);
    } finally {
      await storage.dispose();
    }
  });
});
