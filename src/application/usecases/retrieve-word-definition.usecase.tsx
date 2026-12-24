import { load, type CheerioAPI } from "cheerio";
import { Fragment } from "react";

import { type ReformatNodeOptions, reformatNode, reformatNodeList } from "../services/dom.tsx";

const ETIMOLOGY_SELECTOR = ".n2,.n3";
const DEFINITION_ITEM_FOOTER_SELECTOR = ".c-definitions__item-footer";
const TITLE_SELECTOR = ".c-page-header__title";
const ACEPTION_SELECTOR = ".o-main__article";

const DEFINITION_REFORMAT_OPTIONS = {
  expandAbbreviations: false,
  italicSelectors: ["abbr.c", ".h"],
  boldSelectors: [".n_acep", ".u"],
} satisfies ReformatNodeOptions;

export interface WordSuggestion {
  word: string;
  label: string;
}

export interface WordHtmlProvider {
  getWordHtml(word: string): Promise<{ url: string; html: string }>;
}

export async function retrieveWordDefinitionUsecase({
  rae,
  palabra,
  buildWordLink,
  acepcionIndex,
}: {
  rae: WordHtmlProvider;
  palabra: string;
  buildWordLink: (word: string) => string;
  acepcionIndex: number;
}) {
  const { url, html } = await rae.getWordHtml(palabra);
  const $ = load(html);

  const resultados = $("#resultados");
  const acepciones = resultados.find(ACEPTION_SELECTOR).toArray();
  const acepcion = acepciones[acepcionIndex] || acepciones[0];
  const word = acepcion ? $(acepcion).find(TITLE_SELECTOR).first().text() : "";

  if (!acepcion || !word) {
    return parseSuggestions($);
  }

  const definiciones = $(acepcion)
    .find("[class^=j]")
    .toArray()
    .map((definicion, index) => {
      const itemFooter = $(definicion).find(DEFINITION_ITEM_FOOTER_SELECTOR).first();
      itemFooter.remove();
      itemFooter.find(".c-word-list").each((index, node) => {
        $(node).before(index ? "\n    " : "    ");
      });

      itemFooter.find(".d").each((_, x) => {
        $(x).append(" ");
      });

      itemFooter.find(".sin").each((_, x) => {
        const a = $("<a>");
        a.attr("href", buildWordLink($(x).text()));

        $(x).replaceWith(a);
        a.append(x);
      });

      const footerNode = itemFooter[0];
      return (
        <Fragment key={index}>
          {reformatNode(definicion, DEFINITION_REFORMAT_OPTIONS, $)}
          {footerNode && (
            <Fragment>
              {"\n"}
              {reformatNode(footerNode, { expandAbbreviations: false }, $)}
            </Fragment>
          )}
        </Fragment>
      );
    });

  const more = $(acepcion)
    .find(".k5,.k6")
    .toArray()
    .map((node) => {
      const title = reformatNode(node, {}, $);
      const moreAcepciones = [];

      for (const x of $(node).next().find(".m").toArray()) {
        moreAcepciones.push(reformatNode(x, DEFINITION_REFORMAT_OPTIONS, $));
      }
      return { title, acepciones: moreAcepciones };
    });

  const etimologiaNode = $(acepcion).find(ETIMOLOGY_SELECTOR).first();
  const etimologia = etimologiaNode.length
    ? reformatNodeList(etimologiaNode.contents().toArray(), {}, $)
    : null;

  return {
    url,
    word,
    etimologia,
    definiciones,
    more,
    acepciones: acepciones.map((node) => $(node).find(TITLE_SELECTOR).first().text()),
  };
}

function parseSuggestions($: CheerioAPI) {
  const itemList = $(".item-list");
  if (!itemList.length) return null;

  const sugerencias: WordSuggestion[] = [];
  for (const sugerencia of itemList.find(".n1").toArray()) {
    const link = $(sugerencia).find("a").first();
    const href = link.attr("href");
    if (!href) continue;
    sugerencias.push({
      word: href.replace(/^\//, ""),
      label: $(sugerencia).text(),
    });
  }

  return { sugerencias };
}
