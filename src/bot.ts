import { react } from "$interfaces/middlewares/react.middleware.tsx";
import { autoRetry } from "@grammyjs/auto-retry";
import { hydrate } from "@grammyjs/hydrate";
import { Api, Bot } from "grammy";
import type { BotFullInfo } from "grammy/types";
import { generateUpdateMiddleware } from "telegraf-middleware-console-time";

import { AUTHOR, BOT_TOKEN, runAsWebhook } from "./config.ts";
import type { AppContextType } from "./context.ts";
import { notifyAdmin } from "./infrastructure/helpers/notify-admin.ts";
import { DbContext } from "./infrastructure/kv/dbcontext.ts";
import { withDb } from "./infrastructure/kv/middleware.ts";
import { setupCommands } from "./interfaces/command-registry.ts";
import { SessionManager } from "./session/sessions.ts";
import { waitUntil } from "./utils.ts";

let apiInstance: Api | undefined;
let botInitPromise: Promise<Bot<AppContextType>> | undefined;

function configureApi(api: Api) {
  api.config.use(autoRetry());
}

export function getApi() {
  if (!apiInstance) {
    apiInstance = new Api(BOT_TOKEN);
    configureApi(apiInstance);
  }
  return apiInstance;
}

/**
 * Lazily initializes and caches the bot instance per runtime/lambda instance:
 * loads cached `botInfo` from Redis, registers commands and `bot.catch`,
 * calls `bot.init()` if needed, and persists `botInfo` back to Redis.
 */
export function initBot(): Promise<Bot<AppContextType>> {
  if (!botInitPromise) {
    botInitPromise = initializeBot().catch((error) => {
      botInitPromise = undefined;
      throw error;
    });
  }

  return botInitPromise;
}

async function initializeBot() {
  let initialBotInfo: BotFullInfo | undefined;
  try {
    initialBotInfo = await DbContext.use((db) => db.botInfo.get());
  } catch (error) {
    console.warn("Failed to load cached botInfo from Redis:", error);
  }

  const instance = new Bot<AppContextType>(BOT_TOKEN, {
    botInfo: initialBotInfo ?? undefined,
  });

  configureApi(instance.api);

  if (!runAsWebhook) {
    instance.use(generateUpdateMiddleware());
  }

  const getDb = () => DbContext.connect();

  instance.use(
    withDb(getDb),
    hydrate(),
    react(),
    SessionManager.middleware(getDb),
    async (ctx, next) => {
      ctx.isOwner = ctx.from?.username === AUTHOR;
      if (ctx.isOwner && ctx.from?.id) {
        await ctx.db.adminNotifier.register(ctx.from.id);
      }
      return next();
    },
  );

  await setupCommands(instance, AUTHOR);

  instance.catch((error) => {
    console.error('Error caught in "bot.catch":', String(error) + "\n" + error.stack);
    waitUntil(
      notifyAdmin({
        api: error.ctx.api,
        adminNotifier: error.ctx.db?.adminNotifier ?? DbContext.connect().adminNotifier,
        context: "bot.catch",
        error,
      }),
    );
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
}
