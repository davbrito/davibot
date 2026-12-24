import { GrammyError } from "grammy";
import { describe, expect, it } from "vitest";

import { ignoreMessageNotModified, isMessageNotModifiedError } from "./telegram-errors.ts";

function grammyError(error_code: number, description: string) {
  return new GrammyError(
    "Call failed",
    { ok: false, error_code, description },
    "editMessageText",
    {},
  );
}

describe("telegram-errors", () => {
  it("detects Telegram's message-not-modified error", () => {
    expect(
      isMessageNotModifiedError(
        grammyError(400, "Bad Request: message is not modified: specified new message content"),
      ),
    ).toBe(true);
    expect(
      isMessageNotModifiedError(grammyError(400, "Bad Request: message to edit not found")),
    ).toBe(false);
    expect(isMessageNotModifiedError(new Error("other"))).toBe(false);
  });

  it("ignores only message-not-modified errors", async () => {
    await expect(
      ignoreMessageNotModified(
        Promise.reject(
          grammyError(400, "Bad Request: message is not modified: specified new message content"),
        ),
      ),
    ).resolves.toBeUndefined();

    await expect(
      ignoreMessageNotModified(
        Promise.reject(grammyError(400, "Bad Request: message to edit not found")),
      ),
    ).rejects.toBeInstanceOf(GrammyError);

    await expect(ignoreMessageNotModified(Promise.resolve("ok"))).resolves.toBe("ok");
  });
});
