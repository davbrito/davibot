import { describe, expect, it, vi } from "vitest";

import type { AppContextType } from "../../context.ts";
import { loaderMessage } from "./loader.tsx";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("loaderMessage", () => {
  it("waits for the pending reply before running the work and deletes on success", async () => {
    const replyDeferred = deferred<{
      editText: (message: string, options?: unknown) => Promise<void>;
      delete: () => Promise<void>;
    }>();
    const events: string[] = [];
    const message = {
      editText: vi.fn(async (_message: string, _options?: unknown) => {}),
      delete: vi.fn(async () => {
        events.push("delete");
      }),
    };
    const ctx = {
      isOwner: false,
      reply: vi.fn(() => {
        events.push("reply");
        return replyDeferred.promise;
      }),
    } as unknown as AppContextType;

    const run = loaderMessage(
      ctx,
      { pending: "Loading...", error: "Failed", onError: vi.fn() },
      async () => {
        events.push("work");
      },
    );

    await Promise.resolve();
    expect(events).toEqual(["reply"]);

    replyDeferred.resolve(message);
    await run;

    expect(events).toEqual(["reply", "work", "delete"]);
  });

  it("reports errors and edits the pending message with details for the owner", async () => {
    const message = {
      editText: vi.fn(async (_message: string, _options?: unknown) => {}),
      delete: vi.fn(async () => {}),
    };
    const ctx = {
      isOwner: true,
      reply: vi.fn(async () => message),
    } as unknown as AppContextType;
    const onError = vi.fn();

    await loaderMessage(ctx, { pending: "Loading...", error: "Failed", onError }, async () => {
      throw new Error("boom");
    });

    expect(onError).toHaveBeenCalledWith(expect.any(Error));
    expect(message.delete).not.toHaveBeenCalled();
    expect(message.editText).toHaveBeenCalledWith(
      expect.stringContaining("Failed"),
      expect.objectContaining({ parse_mode: "MarkdownV2" }),
    );
    expect(vi.mocked(message.editText).mock.calls[0]?.[0]).toContain("```");
    expect(vi.mocked(message.editText).mock.calls[0]?.[0]).toContain("boom");
  });

  it("does not expose error details to non-owners", async () => {
    const message = {
      editText: vi.fn(async (_message: string, _options?: unknown) => {}),
      delete: vi.fn(async () => {}),
    };
    const ctx = {
      isOwner: false,
      reply: vi.fn(async () => message),
    } as unknown as AppContextType;

    await loaderMessage(
      ctx,
      { pending: "Loading...", error: "Failed", onError: vi.fn() },
      async () => {
        throw new Error("secret detail");
      },
    );

    expect(message.editText).toHaveBeenCalledWith("Failed", { parse_mode: undefined });
    expect(vi.mocked(message.editText).mock.calls[0]?.[0]).not.toContain("secret detail");
  });
});
