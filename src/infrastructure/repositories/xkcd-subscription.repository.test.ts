import { describe, expect, it } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";

describe("XkcdSubscriptionRepository", () => {
  it("toggles subscriptions and lists only subscribed chat ids", async () => {
    const { db, storage } = createTestDatabase();

    try {
      expect(await db.xkcdSubscription.toggleSubscription(456)).toBe(true);
      await db.xkcdSubscription.setSubscription(789, true);
      await db.xkcdSubscription.setSubscription(790, false);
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
});
