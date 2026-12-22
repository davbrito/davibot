import { DbContext } from "$infrastructure/kv/dbcontext.ts";

import { dailyXkcdJobHandler } from "./handlers.ts";

export const XKCD_LAST_RUN_KEY = "cron:xkcd:last_run";

export interface DailyXkcdJobResult {
  ok: true;
  skipped: boolean;
  date: string;
  sent?: number;
}

export interface RunDailyXkcdOptions {
  force?: boolean;
  db?: DbContext;
  handler?: (db: DbContext) => Promise<number>;
  now?: Date;
}

export function getCaracasDateString(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Runs the daily XKCD broadcast at most once per Caracas calendar day
 * (tracked in Redis via `cron:xkcd:last_run`) to avoid duplicate sends.
 */
export async function runDailyXkcdJob(
  options: RunDailyXkcdOptions = {},
): Promise<DailyXkcdJobResult> {
  const execute = async (db: DbContext): Promise<DailyXkcdJobResult> => {
    const today = getCaracasDateString(options.now);
    const lastRun = await db.kv.getItem<string>(XKCD_LAST_RUN_KEY);

    if (!options.force && lastRun === today) {
      return { ok: true, skipped: true, date: today };
    }

    const handler = options.handler ?? dailyXkcdJobHandler;
    const sent = await handler(db);
    await db.kv.setItem(XKCD_LAST_RUN_KEY, today);

    return { ok: true, skipped: false, date: today, sent };
  };

  if (options.db) {
    return execute(options.db);
  }

  return DbContext.use(execute);
}
