import { notifyAdmin } from "$infrastructure/helpers/notify-admin.ts";
import { DbContext } from "$infrastructure/kv/dbcontext.ts";
import { runDailyXkcdJob } from "$interfaces/jobs/controllers.ts";
import { dailyXkcdJobHandler } from "$interfaces/jobs/handlers.ts";
import { serve } from "@hono/node-server";
import { zValidator } from "@hono/zod-validator";
import { green } from "@std/fmt/colors";
import type { Bot } from "grammy";
import { webhookCallback } from "grammy";
import { type Context, Hono } from "hono";
import z from "zod";

import { getApi, initBot } from "../../bot.ts";
import { BOT_SECRET, CRON_SECRET, debugEnabled } from "../../config.ts";
import type { AppContextType } from "../../context.ts";
import { XKCD_CRON_PATH } from "../../deployment.ts";
import { logStart, measureDuration, waitUntil } from "../../utils.ts";
import { renderDictPreview } from "./dict-preview.tsx";

export interface WebhookAppOptions {
  botSecret?: string;
  cronSecret?: string;
  debug?: boolean;
  getBot?: () => Promise<Bot<AppContextType>>;
  clearCache?: () => Promise<void>;
  runDailyXkcd?: () => Promise<unknown>;
}

function secretMatches(expected: string | undefined, actual: string | undefined): boolean {
  return Boolean(expected) && actual === expected;
}

async function handleCacheFlush(
  secret: string,
  botSecret: string | undefined,
  clearCache: () => Promise<void>,
) {
  if (!secretMatches(botSecret, secret)) {
    return Response.json({ error: "Invalid secret" }, { status: 403 });
  }
  await clearCache();
  return Response.json({ ok: true });
}

async function handleSetWebhook(
  req: Request,
  botSecret: string | undefined,
  resolveBot: () => Promise<Bot<AppContextType>>,
) {
  const secret = req.headers.get("x-webhook-secret") || "";
  if (!secretMatches(botSecret, secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 403 });
  }

  const parsed = z.object({ url: z.url() }).safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) {
    return Response.json({ error: "Invalid body" }, { status: 400 });
  }

  try {
    const bot = await resolveBot();
    await bot.api.setWebhook(parsed.data.url, { secret_token: secret });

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
  const clearCache = options.clearCache ?? (() => DbContext.use((db) => db.raeCache.clearCache()));
  const runDailyXkcd =
    options.runDailyXkcd ??
    (() => runDailyXkcdJob({ handler: (db) => dailyXkcdJobHandler(db, getApi()) }));

  let cachedUpdateHandler: ((c: Context) => Promise<Response>) | undefined;

  const getUpdateHandler = async (secretToken: string) => {
    if (!cachedUpdateHandler) {
      const bot = await resolveBot();
      const handleUpdate = webhookCallback(bot, "hono", {
        secretToken,
      });
      cachedUpdateHandler = (c: Context) => handleUpdate(c);
    }
    return cachedUpdateHandler;
  };

  const app = new Hono();

  app.use((_c, next) => measureDuration(next()));

  app.post("/cache/flush", zValidator("json", z.object({ secret: z.string() })), (c) =>
    handleCacheFlush(c.req.valid("json").secret, botSecret, clearCache),
  );

  app.post("/webhook", (c) => handleSetWebhook(c.req.raw, botSecret, resolveBot));

  app.get(XKCD_CRON_PATH, async (c) => {
    const authHeader = c.req.header("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : "";
    if (!secretMatches(cronSecret, token)) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const result = await runDailyXkcd();
    return c.json(result);
  });

  app.post("/", async (c) => {
    if (!botSecret) {
      return c.json({ error: "BOT_SECRET is not configured" }, 500);
    }

    const handleUpdate = await getUpdateHandler(botSecret);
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
      const { status, html } = await renderDictPreview(c.req.query("word"), () =>
        DbContext.connect(),
      );
      c.status(status);
      return c.html(html);
    });
  }

  app.notFound((c) => c.json({ error: "Not found" }, 404));
  app.onError((err, c) => {
    console.error("Internal server error", err);
    waitUntil(
      notifyAdmin({
        api: getApi(),
        adminNotifier: DbContext.connect().adminNotifier,
        context: "HTTP server",
        error: err,
      }),
    );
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
        logStart(bot, { hostname: info.address, port: info.port });
      },
    );

    const shutdown = () => {
      server.close(() => resolve());
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  });
}
