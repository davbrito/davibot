import { initBot } from "$infrastructure/bot.ts";
import { DbContext } from "$infrastructure/kv/dbcontext.ts";
import { serveWebhook } from "$interfaces/webhook/server.ts";
import type { Api, Bot, RawApi } from "grammy";

import { BOT_SECRET, runAsWebhook } from "./config.ts";
import type { AppContextType } from "./context.ts";
import { logStart } from "./utils.ts";

async function main() {
  console.log("Starting bot...");

  const bot = await initBot();

  if (runAsWebhook) {
    if (!BOT_SECRET) {
      console.error("BOT_SECRET is required in webhook mode");
      process.exit(1);
    }
    const port = process.env.PORT ? Number(process.env.PORT) : undefined;
    await serveWebhook(bot, BOT_SECRET, port);
  } else {
    await serveLongPolling(bot);
  }
}

if (import.meta.main) {
  main();
}

async function serveLongPolling(bot: Bot<AppContextType, Api<RawApi>>) {
  const gracefulShutdown = async () => {
    console.log("Shutting down gracefully...");
    await bot.stop();
    process.exit();
  };

  process.on("SIGINT", gracefulShutdown);
  process.on("SIGTERM", gracefulShutdown);
  process.on("unhandledRejection", gracefulShutdown);
  process.on("uncaughtException", gracefulShutdown);
  try {
    await bot.start({
      onStart: (info) => {
        console.log("Bot info:", info);
        DbContext.use((db) => db.botInfo.set(info));
        logStart(bot);
      },
    });
  } catch (error) {
    console.error("Error starting bot:", error);
  } finally {
    process.off("SIGINT", gracefulShutdown);
    process.off("SIGTERM", gracefulShutdown);
    process.off("unhandledRejection", gracefulShutdown);
    process.off("uncaughtException", gracefulShutdown);
  }
}
