import { describe, expect, it, vi } from "vitest";

import { createTestBot } from "../../../test/telegram-bot.ts";
import { createWebhookApp } from "./server.ts";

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
  });

  it("dispatches authorized Telegram webhook updates", async () => {
    const bot = createTestBot();
    const handler = vi.fn(async () => {});
    bot.use(handler);
    const app = createWebhookApp({
      botSecret: "bot-secret",
      debug: false,
      getBot: async () => bot,
    });

    const res = await app.request("/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-bot-api-secret-token": "bot-secret",
      },
      body: JSON.stringify({ update_id: 1 }),
    });
    expect(res.status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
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

  it("flushes the cache with the configured implementation", async () => {
    const clearCache = vi.fn().mockResolvedValue(undefined);
    const app = createWebhookApp({
      botSecret: "bot-secret",
      debug: false,
      clearCache,
    });

    const res = await app.request("/cache/flush", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: "bot-secret" }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(clearCache).toHaveBeenCalledTimes(1);
  });

  it("validates and sets the Telegram webhook", async () => {
    const bot = createTestBot();
    const setWebhook = vi.fn();
    bot.api.config.use((prev, method, payload, signal) => {
      if (method === "setWebhook") {
        setWebhook(payload);
        return Promise.resolve({ ok: true, result: true }) as ReturnType<typeof prev>;
      }
      return prev(method, payload, signal);
    });
    const app = createWebhookApp({
      botSecret: "bot-secret",
      debug: false,
      getBot: async () => bot,
    });

    const unauthorized = await app.request("/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-secret": "wrong" },
      body: JSON.stringify({ url: "https://example.com/hook" }),
    });
    expect(unauthorized.status).toBe(403);

    const invalidBody = await app.request("/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-secret": "bot-secret" },
      body: JSON.stringify({ url: "not-a-url" }),
    });
    expect(invalidBody.status).toBe(400);

    const ok = await app.request("/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-secret": "bot-secret" },
      body: JSON.stringify({ url: "https://example.com/hook" }),
    });
    expect(ok.status).toBe(200);
    expect(setWebhook).toHaveBeenCalledWith({
      url: "https://example.com/hook",
      secret_token: "bot-secret",
    });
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
