import "$interfaces/jobs/controllers.ts";
import { getBot } from "$infrastructure/bot.ts";
import { setupCommands } from "$infrastructure/commands.ts";
import { notifyAdmin } from "$infrastructure/helpers/notify-admin.ts";
import { DbContext } from "$infrastructure/kv/dbcontext.ts";
import { serveWebhook } from "$interfaces/webhook/server.ts";
import type { Api, Bot, RawApi } from "grammy";
import { Composer } from "grammy";

import { AUTHOR, BOT_SECRET, runAsWebhook } from "./config.ts";
import type { AppContextType } from "./context.ts";
import { logStart, waitUntil } from "./utils.ts";

async function main() {
  console.log("Starting bot...");

  const initialBotInfo = await DbContext.use((db) => db.botInfo.get());
  const bot = getBot(initialBotInfo ?? undefined, AUTHOR);

  await setupCommands(new Composer(), bot, AUTHOR);

  bot.catch((error) => {
    console.error('Error caught in "bot.catch":', String(error) + "\n" + error.stack);
    waitUntil(notifyAdmin(error.ctx.api, "bot.catch", error));
  });

  if (runAsWebhook) {
    if (!BOT_SECRET) {
      console.error("BOT_SECRET is required in webhook mode");
      process.exit(1);
    }
    await serveWebhook(bot, BOT_SECRET);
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
