import { Bot } from "grammy";
import { describe, expect, it, vi } from "vitest";

import type { AppContextType } from "../../context.ts";
import { createWebhookApp } from "./server.ts";

function createTestBot() {
  const bot = new Bot<AppContextType>("123:test", {
    botInfo: {
      id: 123,
      is_bot: true,
      first_name: "Davibot",
      username: "davibot_test_bot",
      can_join_groups: true,
      can_read_all_group_messages: false,
      supports_inline_queries: true,
      can_connect_to_business: false,
      has_main_web_app: false,
      has_topics_enabled: false,
      allows_users_to_create_topics: false,
      supports_guest_queries: false,
      needs_inline_query_location: false,
      has_topic_sidebar: false,
      can_manage_bots: false,
      supports_join_request_queries: false,
    },
  });
  return bot;
}

describe("createWebhookApp", () => {
  it("rejects unauthorized /api/cron/xkcd requests", async () => {
    const runDailyXkcd = vi.fn();
    const app = createWebhookApp({
      botSecret: "bot-secret",
      cronSecret: "cron-secret",
      debug: false,
      runDailyXkcd,
    });

    const missingAuth = await app.request("/api/cron/xkcd");
    expect(missingAuth.status).toBe(401);

    const wrongAuth = await app.request("/api/cron/xkcd", {
      headers: { Authorization: "Bearer wrong" },
    });
    expect(wrongAuth.status).toBe(401);
    expect(runDailyXkcd).not.toHaveBeenCalled();
  });

  it("rejects /api/cron/xkcd when CRON_SECRET is not configured", async () => {
    const runDailyXkcd = vi.fn();
    const app = createWebhookApp({
      botSecret: "bot-secret",
      cronSecret: "",
      debug: false,
      runDailyXkcd,
    });

    const res = await app.request("/api/cron/xkcd", {
      headers: { Authorization: "Bearer " },
    });
    expect(res.status).toBe(401);
    expect(runDailyXkcd).not.toHaveBeenCalled();
  });

  it("runs daily xkcd job when authorized", async () => {
    const runDailyXkcd = vi.fn().mockResolvedValue({
      ok: true,
      skipped: false,
      date: "2026-12-21",
      sent: 2,
    });
    const app = createWebhookApp({
      botSecret: "bot-secret",
      cronSecret: "cron-secret",
      debug: false,
      runDailyXkcd,
    });

    const res = await app.request("/api/cron/xkcd", {
      headers: { Authorization: "Bearer cron-secret" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      skipped: false,
      date: "2026-12-21",
      sent: 2,
    });
    expect(runDailyXkcd).toHaveBeenCalledTimes(1);
  });

  it("rejects Telegram webhook updates with invalid secret token", async () => {
    const bot = createTestBot();
    const getBot = vi.fn().mockResolvedValue(bot);
    const app = createWebhookApp({
      botSecret: "bot-secret",
      debug: false,
      getBot,
    });

    const res = await app.request("/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-bot-api-secret-token": "wrong",
      },
      body: JSON.stringify({ update_id: 1 }),
    });
    expect(res.status).toBe(401);
    expect(getBot).toHaveBeenCalledTimes(1);
  });

  it("rejects /cache/flush with invalid secret", async () => {
    const app = createWebhookApp({
      botSecret: "bot-secret",
      debug: false,
    });

    const res = await app.request("/cache/flush", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: "wrong" }),
    });
    expect(res.status).toBe(403);
  });

  it("hides /dict when debug is false and exposes it when debug is true", async () => {
    const prodApp = createWebhookApp({
      botSecret: "bot-secret",
      debug: false,
    });
    expect((await prodApp.request("/dict")).status).toBe(404);

    const debugApp = createWebhookApp({
      botSecret: "bot-secret",
      debug: true,
    });
    expect((await debugApp.request("/dict")).status).toBe(400);
  });
});
