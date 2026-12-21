import { describe, expect, it } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";
import { importLegacyKv, normalizeLegacyKey } from "./legacy-import.ts";

describe("legacy Deno KV import", () => {
  it("normalizes key arrays to unstorage keys and skips the RAE cache", () => {
    expect(normalizeLegacyKey(["bot-info"])).toBe("bot-info");
    expect(normalizeLegacyKey(["admin_chat_ids"])).toBe("admin_chat_ids");
    expect(normalizeLegacyKey(["session", "abc"])).toBe("session:abc");
    expect(normalizeLegacyKey(["xkcd_subscription", -100123])).toBe("xkcd_subscription:-100123");
    expect(normalizeLegacyKey(["rae-cache", "hola", 0])).toBeNull();
  });

  it("imports entries idempotently and merges legacy numeric subscriptions", async () => {
    const { db, storage, redis } = createTestDatabase();

    try {
      await db.kv.setItem("xkcd_subscription:456", true);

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
      expect(redis.keys()).toEqual([]);

      expect(await db.botInfo.get()).toEqual({ id: 1, username: "bot" });
      expect(await db.adminNotifier.getIds()).toEqual([111, 222]);
      expect(await db.session.getSession("abc")).toEqual({
        hiRequestId: 3,
        xkcdSubscription: true,
      });
      expect(await db.kv.getItem<boolean>("xkcd_subscription:123")).toBe(true);
      expect(await db.kv.getItem<boolean>("xkcd_subscription:456")).toBe(true);

      const subscribed: number[] = [];
      for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
        subscribed.push(chatId);
      }
      expect(subscribed.sort((a, b) => a - b)).toEqual([123, 456]);

      expect(await importLegacyKv(db, entries)).toEqual(summary);
      expect(await db.kv.getItem<boolean>("xkcd_subscription:123")).toBe(true);
    } finally {
      await storage.dispose();
    }
  });
});
