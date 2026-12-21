import type { BotFullInfo } from "grammy/types";
import { createStorage } from "unstorage";
import denoKVDriver from "unstorage/drivers/deno-kv";
import { describe, expect, it } from "vitest";

import { createMemoryKv } from "../../../test/memory-kv.ts";
import { DbContext } from "./dbcontext.ts";

async function createDb() {
  const kv = createMemoryKv();
  const storage = createStorage({
    driver: denoKVDriver({ openKv: () => Promise.resolve(kv) }),
  });
  return { db: new DbContext(kv, storage), kv, storage };
}

describe("DbContext", () => {
  it("reads values written before the unstorage migration", async () => {
    const { db, kv, storage } = await createDb();

    try {
      await kv.set(["bot-info"], { id: 1, username: "bot" });
      await kv.set(["admin_chat_ids"], [111, 222]);
      await kv.set(["session", "abc"], {
        __d: { hiRequestId: null, xkcdSubscription: true },
      });

      expect(await db.botInfo.get()).toEqual({ id: 1, username: "bot" });
      expect(await db.adminNotifier.getIds()).toEqual([111, 222]);
      expect(await db.session.getSession("abc")).toEqual({
        hiRequestId: null,
        xkcdSubscription: true,
      });
    } finally {
      await storage.dispose();
    }
  });

  it("persists small stores through unstorage", async () => {
    const { db, storage } = await createDb();
    const botInfo = { id: 1, username: "bot" } as unknown as BotFullInfo;

    try {
      await db.botInfo.set(botInfo);
      await db.adminNotifier.register(123);
      await db.adminNotifier.register(123);
      await db.session.setSession("a", {
        __d: { hiRequestId: 7, xkcdSubscription: false },
      });
      await db.session.setSession("b", {
        __d: { hiRequestId: null, xkcdSubscription: true },
      });

      expect(await db.botInfo.get()).toEqual(botInfo);
      expect(await db.adminNotifier.getIds()).toEqual([123]);

      const sessionKeys: string[] = [];
      for await (const [key] of db.session.listSessionsRaw()) {
        sessionKeys.push(key);
      }
      expect(sessionKeys.sort()).toEqual(["a", "b"]);

      await db.session.deleteSession("a");
      expect(await db.session.getSession("a")).toBeUndefined();
    } finally {
      await storage.dispose();
    }
  });

  it("migrates legacy numeric xkcd subscriptions lazily", async () => {
    const { db, kv, storage } = await createDb();

    try {
      await kv.set(["xkcd_subscription", 123], true);

      const before: number[] = [];
      for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
        before.push(chatId);
      }
      expect(before).toEqual([123]);

      expect(await db.xkcdSubscription.toggleSubscription(123)).toBe(false);
      expect(await db.kv.getItem("xkcd_subscription:123")).toBe(false);
      expect((await kv.get(["xkcd_subscription", 123])).value).toBeNull();

      const after: number[] = [];
      for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
        after.push(chatId);
      }
      expect(after).toEqual([]);
    } finally {
      await storage.dispose();
    }
  });

  it("toggles new xkcd subscriptions", async () => {
    const { db, storage } = await createDb();

    try {
      expect(await db.xkcdSubscription.toggleSubscription(456)).toBe(true);

      const subscribed: number[] = [];
      for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
        subscribed.push(chatId);
      }
      expect(subscribed).toEqual([456]);

      expect(await db.xkcdSubscription.toggleSubscription(456)).toBe(false);
    } finally {
      await storage.dispose();
    }
  });
});
