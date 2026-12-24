import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { reformatNode } from "./dom.tsx";

describe("reformatNode", () => {
  it("maps RAE markup to bold, italic, links and expanded abbreviations", () => {
    const $ = load(`
      <div id="root">
        <p class="n_acep">
          <abbr class="c" title="adjetivo">adj.</abbr>
          <em class="h">hola</em>
          <a href="/casa">casa</a>
        </p>
      </div>
    `);
    const root = $("#root")[0]!;

    const html = renderToStaticMarkup(
      <>
        {reformatNode(
          root,
          {
            italicSelectors: ["abbr.c", ".h"],
            boldSelectors: [".n_acep", ".u"],
          },
          $,
        )}
      </>,
    );

    expect(html).toMatch(/<b>[\s\S]*<i>adjetivo<\/i>[\s\S]*casa[\s\S]*<\/b>/);
    expect(html).toContain("<i>adjetivo</i>");
    expect(html).toContain("<em>hola</em>");
    expect(html).toContain('<a href="/casa">casa</a>');
  });

  it("supports underline selectors and keeps abbreviation text when expansion is disabled", () => {
    const $ = load(`
      <div id="root">
        <span class="u">subrayado</span>
        <abbr class="c" title="adjetivo">adj.</abbr>
      </div>
    `);
    const root = $("#root")[0]!;

    const html = renderToStaticMarkup(
      <>
        {reformatNode(
          root,
          {
            expandAbbreviations: false,
            underlineSelectors: [".u"],
          },
          $,
        )}
      </>,
    );

    expect(html).toContain("<u>subrayado</u>");
    expect(html).toContain("adj.");
    expect(html).not.toContain("adjetivo");
  });

  it("omits comments and keeps plain text untouched", () => {
    const $ = load(`<div id="root">texto<!-- oculto --></div>`);
    const root = $("#root")[0]!;

    const html = renderToStaticMarkup(<>{reformatNode(root, {}, $)}</>);

    expect(html).toBe("texto");
  });
});
