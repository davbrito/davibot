import type { BotFullInfo } from "grammy/types";
import { describe, expect, it } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";

describe("DbContext", () => {
  it("persists bot info, admin IDs and sessions through unstorage", async () => {
    const { db, storage } = createTestDatabase();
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

      expect(await db.session.getSession("a")).toEqual({
        hiRequestId: 7,
        xkcdSubscription: false,
      });

      await db.session.deleteSession("a");
      expect(await db.session.getSession("a")).toBeUndefined();
    } finally {
      await storage.dispose();
    }
  });

  it("lists session pairs only from the session prefix", async () => {
    const { db, storage } = createTestDatabase();

    try {
      await db.kv.setItem("session:one", {
        __d: { hiRequestId: 1, xkcdSubscription: false },
      });
      await db.kv.setItem("session:two", {
        __d: { hiRequestId: null, xkcdSubscription: true },
      });
      await db.kv.setItem("bot-info", { id: 1, username: "bot" });

      const entries: Array<readonly [string, unknown]> = [];
      for await (const entry of db.listKVPairs("session:")) {
        entries.push(entry);
      }

      expect(entries.map(([key]) => key).sort()).toEqual(["session:one", "session:two"]);
    } finally {
      await storage.dispose();
    }
  });
});
