import type { IAuthService } from "$application/services/auth.service.ts";
import { clearCacheUseCase } from "$application/usecases/clear-cache.usecase.ts";
import { AuthServiceAdapter } from "$infrastructure/adapters/auth.adapter.ts";
import { getApi, initBot } from "$infrastructure/bot.ts";
import { notifyAdmin } from "$infrastructure/helpers/notify-admin.ts";
import { DbContext } from "$infrastructure/kv/dbcontext.ts";
import { runDailyXkcdJob } from "$interfaces/jobs/controllers.ts";
import { serve } from "@hono/node-server";
import { zValidator } from "@hono/zod-validator";
import { green } from "@std/fmt/colors";
import type { Bot } from "grammy";
import { webhookCallback } from "grammy";
import { type Context, Hono } from "hono";
import z from "zod";

import { BOT_SECRET, CRON_SECRET, debugEnabled } from "../../config.ts";
import type { AppContextType } from "../../context.ts";
import { logStart, measureDuration, waitUntil } from "../../utils.ts";
import { renderDictPreview } from "./dict-preview.tsx";

export interface WebhookAppOptions {
  botSecret?: string;
  cronSecret?: string;
  debug?: boolean;
  getBot?: () => Promise<Bot<AppContextType>>;
  clearCache?: (db: DbContext) => Promise<void>;
  runDailyXkcd?: () => Promise<unknown>;
}

async function handleCacheFlush(
  secret: string,
  botSecret: string | undefined,
  auth: IAuthService,
  clearCache: (db: DbContext) => Promise<void>,
) {
  if (!botSecret || !auth.verify(secret)) {
    return Response.json({ error: "Invalid secret" }, { status: 403 });
  }
  await DbContext.use(clearCache);
  return Response.json({ ok: true });
}

async function handleSetWebhook(
  req: Request,
  botSecret: string | undefined,
  auth: IAuthService,
  resolveBot: () => Promise<Bot<AppContextType>>,
) {
  try {
    const { url } = await req.json().then(z.object({ url: z.url() }).parse);
    const secret = req.headers.get("x-webhook-secret") || "";
    if (!botSecret || !auth.verify(secret)) {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }

    const bot = await resolveBot();
    await bot.api.setWebhook(url, { secret_token: secret });

    return Response.json({ ok: true });
  } catch (error) {
    console.error("Error setting webhook", String(error));
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export function createWebhookApp(options: WebhookAppOptions = {}) {
  const botSecret = options.botSecret ?? BOT_SECRET;
  const cronSecret = options.cronSecret ?? CRON_SECRET;
  const debug = options.debug ?? debugEnabled;
  const resolveBot = options.getBot ?? initBot;
  const clearCache = options.clearCache ?? clearCacheUseCase;
  const runDailyXkcd = options.runDailyXkcd ?? (() => runDailyXkcdJob());

  const botAuth = new AuthServiceAdapter(botSecret ?? "");
  const cronAuth = new AuthServiceAdapter(cronSecret ?? "");

  let cachedUpdateHandler: ((c: Context) => Promise<Response>) | undefined;

  const getUpdateHandler = async () => {
    if (!botSecret) {
      throw new Error("BOT_SECRET is required in webhook mode");
    }
    if (!cachedUpdateHandler) {
      const bot = await resolveBot();
      const handleUpdate = webhookCallback(bot, "hono", {
        secretToken: botSecret,
      });
      cachedUpdateHandler = (c: Context) => handleUpdate(c);
    }
    return cachedUpdateHandler;
  };

  const app = new Hono();

  app.use((_c, next) => measureDuration(next()));

  app.post("/cache/flush", zValidator("json", z.object({ secret: z.string() })), (c) =>
    handleCacheFlush(c.req.valid("json").secret, botSecret, botAuth, clearCache),
  );

  app.post("/webhook", (c) => handleSetWebhook(c.req.raw, botSecret, botAuth, resolveBot));

  app.get("/api/cron/xkcd", async (c) => {
    const authHeader = c.req.header("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : "";
    if (!cronSecret || !cronAuth.verify(token)) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const result = await runDailyXkcd();
    return c.json(result);
  });

  app.post("/", async (c) => {
    if (!botSecret) {
      return c.json({ error: "BOT_SECRET is not configured" }, 500);
    }

    const handleUpdate = await getUpdateHandler();
    const response = await handleUpdate(c);

    if (response.status === 401) {
      console.error("Unauthorized request", {
        method: c.req.method,
        path: c.req.path,
        status: response.status,
      });
    } else if (response.status !== 200) {
      console.error("Error handling update", {
        method: c.req.method,
        path: c.req.path,
        status: response.status,
      });
    }
    return response;
  });

  if (debug) {
    app.get("/dict", async (c) => {
      const { status, html } = await renderDictPreview(c.req.query("word"));
      c.status(status);
      return c.html(html);
    });
  }

  app.notFound((c) => c.json({ error: "Not found" }, 404));
  app.onError((err, c) => {
    console.error("Internal server error", err);
    waitUntil(notifyAdmin(getApi(), "HTTP server", err));
    return c.text("Internal Server Error", 500);
  });

  return app;
}

export async function serveWebhook(bot: Bot<AppContextType>, botSecret: string, port = 3000) {
  console.log(green("Running on webhook mode"));
  await bot.init();

  const app = createWebhookApp({
    botSecret,
    getBot: async () => bot,
  });

  await new Promise<void>((resolve) => {
    const server = serve(
      {
        fetch: app.fetch,
        port,
      },
      (info) => {
        void logStart(bot, { hostname: info.address, port: info.port });
      },
    );

    const shutdown = () => {
      server.close(() => resolve());
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  });
}
