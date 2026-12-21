import type { DbContext } from "$infrastructure/kv/dbcontext.ts";
import { load } from "cheerio";
import { Fragment } from "react";

import { reformatNode, reformatNodeList } from "../services/dom.tsx";

const ETIMOLOGY_SELECTOR = ".n2,.n3";
const DEFINITION_ITEM_FOOTER_SELECTOR = ".c-definitions__item-footer";
const TITLE_SELECTOR = ".c-page-header__title";
const ACEPTION_SELECTOR = ".o-main__article";

export async function retrieveWordDefinitionUsecase({
  db,
  palabra,
  botUserName,
  acepcionIndex,
}: {
  db: DbContext;
  palabra: string;
  botUserName: string;
  acepcionIndex: number;
}) {
  const { url, html } = await db.rae.getWordHtml(palabra);
  const $ = load(html);

  const resultados = $("#resultados");

  const acepciones = resultados.find(ACEPTION_SELECTOR).toArray();

  const acepcion = acepciones[acepcionIndex] || acepciones[0];
  const word = acepcion ? $(acepcion).find(TITLE_SELECTOR).first().text() : "";

  if (!acepcion || !word) {
    const itemList = $(".item-list");
    if (!itemList.length) return null;

    return {
      sugerencias: itemList
        .find(".n1")
        .toArray()
        .map((sugerencia) => {
          const link = $(sugerencia).find("a").first();
          const word = link.attr("href")?.replace("/", "");
          return {
            word: word,
            label: $(sugerencia).text(),
          };
        }),
    };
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
        const url = `https://t.me/${encodeURIComponent(
          botUserName,
        )}?text=${encodeURIComponent(`/rae ${$(x).text()}`)}`;
        a.attr("href", url);

        $(x).replaceWith(a);
        a.append(x);
      });

      const footerNode = itemFooter[0];
      return (
        <Fragment key={index}>
          {reformatNode(
            definicion,
            {
              expandAbbreviations: false,
              italicSelectors: ["abbr.c", ".h"],
              boldSelectors: [".n_acep", ".u"],
            },
            $,
          )}
          {footerNode && (
            <Fragment>
              {"\n"}
              {reformatNode(
                footerNode,
                {
                  expandAbbreviations: false,
                },
                $,
              )}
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
      const acepciones = [];

      for (const x of $(node).next().find(".m").toArray() ?? []) {
        acepciones.push(
          reformatNode(
            x,
            {
              expandAbbreviations: false,
              italicSelectors: ["abbr.c", ".h"],
              boldSelectors: [".n_acep", ".u"],
            },
            $,
          ),
        );
      }
      return { title, acepciones };
    });

  const etimologiaNode = $(acepcion).find(ETIMOLOGY_SELECTOR).first();
  const etimologia = etimologiaNode.length
    ? reformatNodeList(etimologiaNode.contents().toArray(), {}, $)
    : null;

  return {
    url,
    word,
    etimologia,
    definiciones: definiciones,
    more,
    hasMore: !!more.length,
    acepciones: acepciones.map((acepcion) => $(acepcion).find(TITLE_SELECTOR).first().text() ?? ""),
  };
}
