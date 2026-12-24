import { makeKeyboardCallbackQuery } from "$infrastructure/helpers/keyboard.ts";
import { InlineKeyboard, InlineQueryResultBuilder } from "grammy";
import { Fragment, type ReactNode } from "react";

import { TELEGRAM_SAFE_TEXT_LIMIT, truncateTelegramHtml } from "./telegram-html.ts";

function createWordDefinitionHeader({ word, etimologia }: { word: string; etimologia: ReactNode }) {
  return (
    <>
      <b>{word}</b>
      {etimologia ? (
        <>
          {"\n\n"}
          {etimologia}
        </>
      ) : null}
    </>
  );
}

function createWordDefinitionFooter({ url }: { url: string }) {
  return <a href={url}>Fuente: RAE</a>;
}

export function createWordDefinitionResponse({
  word,
  etimologia,
  definiciones,
  url,
}: {
  word: string;
  etimologia: ReactNode;
  definiciones: ReactNode[];
  url: string;
}) {
  return {
    content: (
      <>
        {createWordDefinitionHeader({ word, etimologia })}
        {definiciones.map((acepcion, aindex) => (
          <Fragment key={aindex}>
            {"\n\n"}
            {acepcion}
          </Fragment>
        ))}

        {"\n\n"}
        {createWordDefinitionFooter({ url })}
      </>
    ),
  };
}

/**
 * Splits rendered word definitions into Telegram-sized HTML pages.
 */
export function paginateWordDefinitionResponse({
  word,
  etimologia,
  definiciones,
  url,
  render,
  maxLength = TELEGRAM_SAFE_TEXT_LIMIT,
}: {
  word: string;
  etimologia: ReactNode;
  definiciones: ReactNode[];
  url: string;
  render: (node: ReactNode) => string;
  maxLength?: number;
}): string[] {
  const prefix = render(createWordDefinitionHeader({ word, etimologia }));
  const suffix = `\n\n${render(createWordDefinitionFooter({ url }))}`;

  let safePrefix = prefix;
  if (safePrefix.length + suffix.length > maxLength) {
    const prefixBudget = Math.max(0, maxLength - suffix.length);
    safePrefix = truncateTelegramHtml(prefix, prefixBudget);
  }

  const baseLength = safePrefix.length + suffix.length;
  const pages: string[] = [];
  let current: string[] = [];
  let currentLength = baseLength;

  const flush = () => {
    if (!current.length) return;
    pages.push(`${safePrefix}${current.map((html) => `\n\n${html}`).join("")}${suffix}`);
    current = [];
    currentLength = baseLength;
  };

  for (const definicion of definiciones) {
    const html = render(<Fragment>{definicion}</Fragment>);
    const addition = 2 + html.length;

    if (currentLength + addition <= maxLength) {
      current.push(html);
      currentLength += addition;
      continue;
    }

    if (current.length) flush();

    const available = maxLength - baseLength - 2;
    if (available <= 0) {
      pages.push(`${safePrefix}${suffix}`);
      return pages;
    }

    if (html.length <= available) {
      current.push(html);
      currentLength += addition;
      continue;
    }

    const truncated = truncateTelegramHtml(html, available);
    pages.push(`${safePrefix}\n\n${truncated}${suffix}`);
    current = [];
    currentLength = baseLength;
  }

  flush();
  if (!pages.length) pages.push(`${safePrefix}${suffix}`);

  return pages;
}

export function createWordListInlineQueryResult(items: string[]) {
  return items.map((item) =>
    InlineQueryResultBuilder.article(`rae:${item}`, item, {
      reply_markup: new InlineKeyboard().url("🔗", `https://dle.rae.es/${encodeURI(item)}`),
    }).text(item),
  );
}

export function createWordNotFoundResponse(
  palabra: string,
  sugerencias?: {
    word: string | undefined;
    label: string;
  }[],
) {
  let inline_keyboard;

  if (sugerencias?.length) {
    inline_keyboard = new InlineKeyboard();

    for (const { word, label } of sugerencias) {
      inline_keyboard.text(
        label,
        makeKeyboardCallbackQuery("rae", { palabra: word!, acepcion: 0 }),
      );
    }
  }

  return {
    content: (
      <>
        No se ha encontrado la palabra <b>{palabra}</b>.
        {inline_keyboard ? " Quizás quieras buscar:" : ""}
      </>
    ),
    markup: inline_keyboard,
  };
}
