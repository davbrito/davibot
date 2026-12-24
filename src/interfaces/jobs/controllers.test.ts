import { describe, expect, it, vi } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";
import { XKCD_LAST_RUN_KEY } from "../../infrastructure/kv/keys.ts";
import { getCaracasDateString, runDailyXkcdJob } from "./controllers.ts";

describe("runDailyXkcdJob", () => {
  it("formats dates in America/Caracas timezone", () => {
    // 2026-12-22T02:00:00Z is 2026-12-21T22:00:00-04:00 in Caracas
    const utcNight = new Date("2026-12-22T02:00:00.000Z");
    expect(getCaracasDateString(utcNight)).toBe("2026-12-21");
  });

  it("runs once per Caracas day and skips duplicate runs", async () => {
    const { db } = createTestDatabase();
    const handler = vi.fn().mockResolvedValue(3);
    const now = new Date("2026-12-21T13:00:00.000Z");

    const first = await runDailyXkcdJob({ db, handler, now });
    expect(first).toEqual({
      ok: true,
      skipped: false,
      date: "2026-12-21",
      sent: 3,
    });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(await db.kv.getItem<string>(XKCD_LAST_RUN_KEY)).toBe("2026-12-21");

    const second = await runDailyXkcdJob({ db, handler, now });
    expect(second).toEqual({
      ok: true,
      skipped: true,
      date: "2026-12-21",
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("runs again on the next day or when forced", async () => {
    const { db } = createTestDatabase();
    const handler = vi.fn().mockResolvedValue(2);

    await runDailyXkcdJob({
      db,
      handler,
      now: new Date("2026-12-21T13:00:00.000Z"),
    });

    const forced = await runDailyXkcdJob({
      db,
      handler,
      force: true,
      now: new Date("2026-12-21T14:00:00.000Z"),
    });
    expect(forced.skipped).toBe(false);
    expect(handler).toHaveBeenCalledTimes(2);

    const nextDay = await runDailyXkcdJob({
      db,
      handler,
      now: new Date("2026-12-22T13:00:00.000Z"),
    });
    expect(nextDay).toEqual({
      ok: true,
      skipped: false,
      date: "2026-12-22",
      sent: 2,
    });
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it("does not mark last_run when the handler fails", async () => {
    const { db } = createTestDatabase();
    const handler = vi.fn().mockRejectedValue(new Error("boom"));

    await expect(
      runDailyXkcdJob({
        db,
        handler,
        now: new Date("2026-12-21T13:00:00.000Z"),
      }),
    ).rejects.toThrow("boom");

    expect(await db.kv.getItem<string>(XKCD_LAST_RUN_KEY)).toBeNull();
  });
});
