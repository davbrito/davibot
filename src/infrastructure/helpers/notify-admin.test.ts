import type { Api, RawApi } from "grammy";
import { describe, expect, it, vi } from "vitest";

import { notifyAdmin } from "./notify-admin.ts";

function createApi() {
  const sendMessage = vi.fn().mockResolvedValue({});
  const api = { sendMessage } as unknown as Api<RawApi>;
  return { api, sendMessage };
}

describe("notifyAdmin", () => {
  it("sends a plain text notification to every admin", async () => {
    const { api, sendMessage } = createApi();
    const adminNotifier = { getIds: vi.fn().mockResolvedValue([1, 2]) };

    await notifyAdmin({
      api,
      adminNotifier,
      context: "test",
      error: new Error("boom"),
    });

    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[0]?.[0]).toBe(1);
    expect(sendMessage.mock.calls[1]?.[0]).toBe(2);
    expect(sendMessage.mock.calls[0]?.[1]).toContain("Bot Failure — test");
    expect(sendMessage.mock.calls[0]?.[1]).toContain("boom");
    expect(sendMessage.mock.calls[0]?.[2]).toBeUndefined();
  });

  it("does not throw when admin lookup fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const { api } = createApi();
    const adminNotifier = { getIds: vi.fn().mockRejectedValue(new Error("db down")) };

    try {
      await expect(
        notifyAdmin({ api, adminNotifier, context: "test", error: new Error("boom") }),
      ).resolves.toBeUndefined();
      expect(consoleError).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it("does not throw when delivery fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const sendMessage = vi.fn().mockRejectedValue(new Error("blocked"));
    const api = { sendMessage } as unknown as Api<RawApi>;
    const adminNotifier = { getIds: vi.fn().mockResolvedValue([1]) };

    try {
      await expect(
        notifyAdmin({ api, adminNotifier, context: "test", error: new Error("boom") }),
      ).resolves.toBeUndefined();
      expect(consoleError).toHaveBeenCalledWith(
        "Failed to notify admin",
        expect.objectContaining({ chatId: 1 }),
      );
    } finally {
      consoleError.mockRestore();
    }
  });
});
