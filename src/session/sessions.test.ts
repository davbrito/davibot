import { describe, expect, it } from "vitest";

import { createTestDatabase } from "../../test/database.ts";
import type { AppContextType } from "../context.ts";
import { SessionManager } from "./sessions.ts";

describe("SessionManager.middleware", () => {
  it("persists and reloads session data between updates", async () => {
    const { db, storage } = createTestDatabase();

    try {
      const composer = SessionManager.middleware(() => db);

      const first = { chat: { id: 42 }, chatId: 42 } as unknown as AppContextType;
      await composer.middleware()(first, async () => {
        await first.sessionManager.use((session) => {
          session.hiRequestId = 99;
        });
      });

      const second = { chat: { id: 42 }, chatId: 42 } as unknown as AppContextType;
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
