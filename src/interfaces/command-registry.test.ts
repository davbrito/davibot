import type { Update } from "grammy/types";
import { describe, expect, it } from "vitest";

import { createTestBot } from "../../test/telegram-bot.ts";
import type { AppContextType } from "../context.ts";
import { setupCommands } from "./command-registry.ts";

function commandUpdate(command: string): Update {
  return {
    update_id: 1,
    message: {
      message_id: 10,
      date: 0,
      chat: { id: 1, type: "private", first_name: "Test" },
      from: { id: 1, is_bot: false, first_name: "Test", username: "someone" },
      text: command,
      entities: [{ type: "bot_command", offset: 0, length: command.length }],
    },
  };
}

function captureApi(bot: ReturnType<typeof createTestBot>) {
  const calls: Array<{ method: string; payload: unknown }> = [];
  bot.api.config.use((prev, method, payload, signal) => {
    calls.push({ method, payload });
    if (method === "sendMessage") {
      return Promise.resolve({
        ok: true,
        result: { message_id: 1, date: 0, chat: { id: 1, type: "private" } },
      }) as ReturnType<typeof prev>;
    }
    if (method === "setMyCommands") {
      return Promise.resolve({ ok: true, result: true }) as ReturnType<typeof prev>;
    }
    return prev(method, payload, signal);
  });
  return calls;
}

function prepareBot({ owner = false } = {}) {
  const bot = createTestBot();
  const calls = captureApi(bot);
  bot.use(async (ctx, next) => {
    const context = ctx as unknown as AppContextType;
    context.isOwner = owner;
    context.db = {
      adminNotifier: { register: async () => {}, getIds: async () => [] },
    } as unknown as AppContextType["db"];
    context.sessionManager = {
      hi: { isHiRequestReply: async () => false },
      clean: async () => {},
    } as unknown as AppContextType["sessionManager"];
    return next();
  });
  return { bot, calls };
}

function sentText(calls: Array<{ method: string; payload: unknown }>) {
  const send = calls.find((call) => call.method === "sendMessage");
  return (send?.payload as { text?: string } | undefined)?.text ?? "";
}

describe("setupCommands", () => {
  it("lists visible commands in /help and hides owner-only ones", async () => {
    const { bot, calls } = prepareBot();
    await setupCommands(bot, "owner");

    await bot.handleUpdate(commandUpdate("/help"));

    const text = sentText(calls);
    expect(text).toContain("/rae - Busca una palabra en la RAE");
    expect(text).toContain("/help - Show help");
    expect(text).not.toContain("/buildinfo");
    expect(text).not.toContain("/updatecommands");
  });

  it("restricts owner-only commands to the owner", async () => {
    const guest = prepareBot();
    await setupCommands(guest.bot, "owner");
    await guest.bot.handleUpdate(commandUpdate("/buildinfo"));
    expect(sentText(guest.calls)).toBe("");

    const owner = prepareBot({ owner: true });
    await setupCommands(owner.bot, "owner");
    await owner.bot.handleUpdate(commandUpdate("/buildinfo"));
    expect(sentText(owner.calls)).toContain("Build info:");
  });

  it("publishes only visible commands to Telegram", async () => {
    const { bot, calls } = prepareBot({ owner: true });
    await setupCommands(bot, "owner");

    await bot.handleUpdate(commandUpdate("/updatecommands"));

    const call = calls.find((entry) => entry.method === "setMyCommands");
    const commands = (call?.payload as { commands?: Array<{ command: string }> })?.commands ?? [];
    const names = commands.map((command) => command.command);
    expect(names).toContain("rae");
    expect(names).toContain("help");
    expect(names).toContain("dailyxkcd");
    expect(names).not.toContain("buildinfo");
    expect(names).not.toContain("updatecommands");
  });
});
