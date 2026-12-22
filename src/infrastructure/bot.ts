import { withApis } from "$interfaces/middlewares/api.middleware.ts";
import { react } from "$interfaces/middlewares/react.middleware.tsx";
import { autoRetry } from "@grammyjs/auto-retry";
import { hydrate } from "@grammyjs/hydrate";
import { Api, Bot, Composer } from "grammy";
import type { BotFullInfo } from "grammy/types";
import { generateUpdateMiddleware } from "telegraf-middleware-console-time";

import { AUTHOR, BOT_TOKEN, runAsWebhook } from "../config.ts";
import type { AppContextType } from "../context.ts";
import { SessionManager } from "../session/sessions.ts";
import { waitUntil } from "../utils.ts";
import { setupCommands } from "./commands.ts";
import { notifyAdmin } from "./helpers/notify-admin.ts";
import { DbContext } from "./kv/dbcontext.ts";
import { withDb } from "./kv/middleware.ts";

let bot: Bot<AppContextType> | undefined;
let botInitPromise: Promise<Bot<AppContextType>> | undefined;
// The owner is supplied by each entrypoint (Node/Vercel config, Workers
// binding, etc.) so the bot wiring stays runtime-independent.
let botAuthor: string | undefined;

export function getApi() {
  return new Api(BOT_TOKEN);
}

export function getBot(initialBotInfo?: BotFullInfo, author?: string) {
  if (author !== undefined) botAuthor = author;

  if (bot) return bot;
  bot = new Bot<AppContextType>(BOT_TOKEN, {
    botInfo: initialBotInfo ?? undefined,
  });

  bot.api.config.use(autoRetry());

  if (!runAsWebhook) {
    bot.use(generateUpdateMiddleware());
  }

  bot.use(
    withApis(),
    withDb(),
    hydrate(),
    react(),
    SessionManager.middleware(),
    async (ctx, next) => {
      ctx.isOwner = ctx.from?.username === botAuthor;
      if (ctx.isOwner && ctx.from?.id) {
        await ctx.db.adminNotifier.register(ctx.from.id);
      }
      return next();
    },
  );

  return bot;
}

/**
 * Lazily initializes and caches the bot instance per runtime/lambda instance:
 * loads cached `botInfo` from Redis, registers commands and `bot.catch`,
 * calls `bot.init()` if needed, and persists `botInfo` back to Redis.
 */
export function initBot(): Promise<Bot<AppContextType>> {
  if (botInitPromise) return botInitPromise;

  botInitPromise = (async () => {
    let initialBotInfo: BotFullInfo | undefined;
    try {
      initialBotInfo = await DbContext.use((db) => db.botInfo.get());
    } catch (error) {
      console.warn("Failed to load cached botInfo from Redis:", error);
    }

    const instance = getBot(initialBotInfo, AUTHOR);
    await setupCommands(new Composer(), instance, AUTHOR);

    instance.catch((error) => {
      console.error('Error caught in "bot.catch":', String(error) + "\n" + error.stack);
      waitUntil(notifyAdmin(error.ctx.api, "bot.catch", error));
    });

    if (!instance.isInited()) {
      await instance.init();
      try {
        await DbContext.use((db) => db.botInfo.set(instance.botInfo));
      } catch (error) {
        console.warn("Failed to persist botInfo to Redis:", error);
      }
    }

    return instance;
  })().catch((error) => {
    botInitPromise = undefined;
    throw error;
  });

  return botInitPromise;
}
