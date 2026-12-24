import { readFileSync } from "node:fs";

import { retrieveWordDefinitionUsecase } from "$application/usecases/retrieve-word-definition.usecase.tsx";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { createTestDatabase } from "../../../test/database.ts";
import {
  createWordDefinitionResponse,
  paginateWordDefinitionResponse,
} from "./rae-response.helper.tsx";
import { TELEGRAM_SAFE_TEXT_LIMIT } from "./telegram-html.ts";

function fixture(name: string): string {
  return readFileSync(new URL(`../../../test/fixtures/rae/${name}.html`, import.meta.url), "utf8");
}

function stubHtml(html: string) {
  const original = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(new Response(html, { status: 200 }))) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

describe("paginateWordDefinitionResponse", () => {
  it("keeps short definitions in a single page matching the regular response", async () => {
    const { db, storage } = createTestDatabase();
    const restoreFetch = stubHtml(fixture("hola"));

    try {
      const result = await retrieveWordDefinitionUsecase({
        db,
        palabra: "hola",
        botUserName: "test_bot",
        acepcionIndex: 0,
      });
      if (!result || "sugerencias" in result) throw new Error("expected definition result");

      const pages = paginateWordDefinitionResponse({
        ...result,
        render: renderToStaticMarkup,
      });
      const expected = renderToStaticMarkup(
        createWordDefinitionResponse({
          word: result.word,
          etimologia: result.etimologia,
          definiciones: result.definiciones,
          url: result.url,
        }).content,
      );

      expect(pages).toEqual([expected]);
    } finally {
      restoreFetch();
      await storage.dispose();
    }
  });

  it("paginates a real word with many definitions under the Telegram limit", async () => {
    const { db, storage } = createTestDatabase();
    const restoreFetch = stubHtml(fixture("gato"));

    try {
      const result = await retrieveWordDefinitionUsecase({
        db,
        palabra: "gato",
        botUserName: "test_bot",
        acepcionIndex: 0,
      });
      if (!result || "sugerencias" in result) throw new Error("expected definition result");

      const pages = paginateWordDefinitionResponse({
        ...result,
        render: renderToStaticMarkup,
      });

      expect(pages.length).toBeGreaterThan(1);
      for (const page of pages) {
        expect(page.length).toBeLessThanOrEqual(TELEGRAM_SAFE_TEXT_LIMIT);
        expect(page).toContain(`<b>${result.word}</b>`);
        expect(page).toContain('<a href="https://dle.rae.es/gato">Fuente: RAE</a>');
      }
      expect(pages.join("")).toContain("Mamífero de la familia de los félidos");
    } finally {
      restoreFetch();
      await storage.dispose();
    }
  });

  it("truncates a single definition that exceeds the limit and keeps following definitions", () => {
    const hugeDefinition = (
      <>
        <b>1.</b> <a href="https://example.com">{"palabra ".repeat(800)}</a>
      </>
    );

    const pages = paginateWordDefinitionResponse({
      word: "enorme",
      etimologia: null,
      definiciones: [hugeDefinition, <>definición corta</>],
      url: "https://dle.rae.es/enorme",
      render: renderToStaticMarkup,
    });

    expect(pages).toHaveLength(2);
    expect(pages[0]).toContain("…");
    expect(pages[0]!.length).toBeLessThanOrEqual(TELEGRAM_SAFE_TEXT_LIMIT);
    expect(pages[1]).toContain("definición corta");
    for (const page of pages) {
      expect(page.length).toBeLessThanOrEqual(TELEGRAM_SAFE_TEXT_LIMIT);
      expect(page).toContain('<a href="https://dle.rae.es/enorme">Fuente: RAE</a>');
    }
  });
});
