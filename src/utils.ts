import { brightBlack, dim, green } from "@std/fmt/colors";
import { waitUntil as vercelWaitUntil } from "@vercel/functions";
import type { Bot } from "grammy";

import { BOT_TOKEN } from "./config.ts";
import type { AppContextType } from "./context.ts";

export async function logStart(
  bot: Bot<AppContextType>,
  addr?: { hostname: string; port: number },
) {
  await bot.init();
  console.log(
    brightBlack("Connected to telegram"),
    dim(green(`(@${bot.botInfo.username})`)),
    addr ? dim(`listening on ${addr.hostname}:${addr.port}`) : "",
  );
}

/**
 * Keep background work alive after the response is sent when running on
 * Vercel Functions. Outside Vercel, `waitUntil` is a no-op, so we also attach
 * a `.catch` handler to avoid unhandled rejections.
 */
export function waitUntil(promise: Promise<unknown>) {
  const observed = promise.catch((error) => {
    console.error("Background task failed:", error);
  });

  vercelWaitUntil(observed);
}

const numberFormat = new Intl.NumberFormat([], {
  style: "decimal",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export async function measureDuration<T>(promise: Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await promise;
  } finally {
    const duration = performance.now() - start;
    console.log(`Request took ${numberFormat.format(duration)}ms`);
  }
}

export function getFileUrl(file_path: string) {
  return `https://api.telegram.org/file/bot${BOT_TOKEN}/${file_path}`;
}
