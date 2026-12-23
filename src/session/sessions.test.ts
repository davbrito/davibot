import { DbContext } from "$infrastructure/kv/dbcontext.ts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createTestDatabase } from "../../test/database.ts";
import type { AppContextType } from "../context.ts";
import { SessionManager } from "./sessions.ts";

describe("SessionManager.middleware", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("persists and reloads session data between updates", async () => {
    const { db, storage } = createTestDatabase();
    vi.spyOn(DbContext, "use").mockImplementation(((callback: (db: DbContext) => unknown) =>
      callback(db)) as typeof DbContext.use);

    try {
      const composer = SessionManager.middleware();

      const first = { chatId: 42 } as unknown as AppContextType;
      await composer.middleware()(first, async () => {
        await first.sessionManager.use((session) => {
          session.hiRequestId = 99;
        });
      });

      expect(await db.session.getSession("42")).toEqual({
        hiRequestId: 99,
        xkcdSubscription: false,
      });

      const second = { chatId: 42 } as unknown as AppContextType;
      let loadedValue: number | null | undefined;
      await composer.middleware()(second, async () => {
        await second.sessionManager.use((session) => {
          loadedValue = session.hiRequestId;
        });
      });

      expect(loadedValue).toBe(99);
    } finally {
      await storage.dispose();
    }
  });
});
