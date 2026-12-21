import { describe, expect, it } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";

describe("XkcdSubscriptionRepository", () => {
  it("toggles normalized string keys and lists only subscribed chats", async () => {
    const { db, storage } = createTestDatabase();

    try {
      expect(await db.xkcdSubscription.toggleSubscription(456)).toBe(true);
      await db.kv.setItem("xkcd_subscription:789", true);
      await db.kv.setItem("xkcd_subscription:790", false);
      await db.kv.setItem("xkcd_subscription:not-a-chat", true);
      await db.kv.setItem("other:123", true);

      const subscribed: number[] = [];
      for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
        subscribed.push(chatId);
      }
      expect(subscribed.sort((a, b) => a - b)).toEqual([456, 789]);

      expect(await db.xkcdSubscription.toggleSubscription(456)).toBe(false);
      const after: number[] = [];
      for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
        after.push(chatId);
      }
      expect(after).toEqual([789]);
    } finally {
      await storage.dispose();
    }
  });

  it("ignores non-normalized legacy-shaped keys", async () => {
    const { db, storage } = createTestDatabase();

    try {
      // Legacy Deno KV keys were arrays (["xkcd_subscription", chatId]);
      // importing them normalizes to the xkcd_subscription:<chatId> key.
      await db.kv.setItem("xkcd_subscription", { 123: true });

      const subscribed: number[] = [];
      for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
        subscribed.push(chatId);
      }
      expect(subscribed).toEqual([]);
    } finally {
      await storage.dispose();
    }
  });
});
