import { describe, expect, it } from "vitest";

import { truncateTelegramHtml } from "./telegram-html.ts";

describe("truncateTelegramHtml", () => {
  it("leaves html within the limit untouched", () => {
    expect(truncateTelegramHtml("<b>hola</b>", 100)).toBe("<b>hola</b>");
  });

  it("truncates without breaking tags or entities", () => {
    const html = `<b>1.</b> ${'<a href="https://example.com">palabra &amp; más</a> - '.repeat(20)}`;
    const truncated = truncateTelegramHtml(html, 200);

    expect(truncated.length).toBeLessThanOrEqual(200);
    expect(truncated).toContain("…");
    expect(truncated).toContain("palabra");
    expect(truncated).toContain("&amp;");
    expect(truncated).not.toMatch(/&(?!(?:amp|lt|gt|quot|#x27|#\d+);)/);

    for (const tag of ["b", "a"]) {
      const opens = truncated.match(new RegExp(`<${tag}(?:\\s|>)`, "g"))?.length ?? 0;
      const closes = truncated.match(new RegExp(`</${tag}>`, "g"))?.length ?? 0;
      expect(opens).toBe(closes);
    }
  });

  it("closes nested tags in the right order", () => {
    const html = `<b><i>${"texto ".repeat(100)}</i></b>`;
    const truncated = truncateTelegramHtml(html, 80);

    expect(truncated.length).toBeLessThanOrEqual(80);
    expect(truncated.endsWith("</i></b>")).toBe(true);
  });
});
