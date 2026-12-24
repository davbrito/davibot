import { DbContext } from "$infrastructure/kv/dbcontext.ts";
import { XKCD_LAST_RUN_KEY } from "$infrastructure/kv/keys.ts";

import { XKCD_CRON_TIMEZONE } from "../../deployment.ts";

export interface DailyXkcdJobResult {
  ok: true;
  skipped: boolean;
  date: string;
  sent?: number;
}

export interface RunDailyXkcdOptions {
  handler: (db: DbContext) => Promise<number>;
  force?: boolean;
  db?: DbContext;
  now?: Date;
}

export function getCaracasDateString(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: XKCD_CRON_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Runs the daily XKCD broadcast at most once per Caracas calendar day
 * (tracked in Redis via `cron:xkcd:last_run`) to avoid duplicate sends.
 */
export async function runDailyXkcdJob(options: RunDailyXkcdOptions): Promise<DailyXkcdJobResult> {
  const execute = async (db: DbContext): Promise<DailyXkcdJobResult> => {
    const today = getCaracasDateString(options.now);
    const lastRun = await db.kv.getItem<string>(XKCD_LAST_RUN_KEY);

    if (!options.force && lastRun === today) {
      return { ok: true, skipped: true, date: today };
    }

    const sent = await options.handler(db);
    await db.kv.setItem(XKCD_LAST_RUN_KEY, today);

    return { ok: true, skipped: false, date: today, sent };
  };

  if (options.db) {
    return execute(options.db);
  }

  return DbContext.use(execute);
}
