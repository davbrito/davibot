import { retrieveWordDefinitionUsecase } from "$application/usecases/retrieve-word-definition.usecase.tsx";
import { ignoreMessageNotModified } from "$infrastructure/helpers/telegram-errors.ts";
import { searchDictionaryEntries } from "$infrastructure/repositories/rae-dictionary.repository.ts";
import type {
  CallbackQueryContext,
  ChosenInlineResultContext,
  CommandContext,
  InlineQueryContext,
  NextFunction,
} from "grammy";
import { InlineKeyboard } from "grammy";
import { Fragment, type ReactNode } from "react";

import type { AppContextType } from "../../context.ts";
import {
  RAE_CALLBACK,
  RAE_MORE_CALLBACK,
  createInlineKeyboardPagination,
  createRaeTelegramLink,
  makeKeyboardCallbackQuery,
  readKeyboardCallbackQuery,
} from "../helpers/rae-protocol.ts";
import {
  createWordListInlineQueryResult,
  createWordNotFoundResponse,
  paginateWordDefinitionResponse,
} from "../helpers/rae-response.helper.tsx";

export async function raeMoreCallbackQueryHandler(ctx: CallbackQueryContext<AppContextType>) {
  const { palabra, acepcion, pagina, edit } = readKeyboardCallbackQuery(ctx.match[1] || "");

  await replyMore(ctx, acepcion, pagina, palabra, edit);
  await ctx.callbackQuery.answer();
}

export async function raeCallbackQueryHandler(ctx: CallbackQueryContext<AppContextType>) {
  const { palabra, acepcion, pagina, edit } = readKeyboardCallbackQuery(ctx.match[1] || "");
  await replyWithWord({ ctx, palabra, acepcionIndex: acepcion, page: pagina, edit });
  await ctx.callbackQuery.answer();
}

export async function raeCommandHandler(ctx: CommandContext<AppContextType>) {
  const palabra = ctx.match;
  await replyWithWord({ ctx, palabra, acepcionIndex: 0, edit: false });
}

export async function raeInlineQueryHandler(ctx: InlineQueryContext<AppContextType>) {
  const palabra = ctx.match[1]!;
  const items = await searchDictionaryEntries(palabra);
  await ctx.inlineQuery.answer(createWordListInlineQueryResult(items), {
    is_personal: false,
    button: !items.length
      ? { text: "No se encontraron resultados", start_parameter: RAE_CALLBACK }
      : undefined,
  });
}

export async function raeChosenInlineResultHandler(
  ctx: ChosenInlineResultContext<AppContextType>,
  next: NextFunction,
) {
  const palabra = ctx.match[1]!;
  const messageId = ctx.chosenInlineResult.inline_message_id;
  if (!messageId) return next();
  await replyWithWord({
    ctx,
    palabra,
    acepcionIndex: 0,
    editInlineMessageId: messageId,
  });
}

async function fetchWordDefinition(ctx: AppContextType, palabra: string, acepcionIndex: number) {
  return await retrieveWordDefinitionUsecase({
    rae: ctx.db.rae,
    palabra,
    buildWordLink: (linkWord) => createRaeTelegramLink(ctx.me.username ?? "", linkWord),
    acepcionIndex,
  });
}

async function replyNotFound(
  ctx: AppContextType,
  palabra: string,
  sugerencias?: Parameters<typeof createWordNotFoundResponse>[1],
) {
  const response = createWordNotFoundResponse(palabra, sugerencias);

  await ctx.replyWithReact(response.content, {
    reply_markup: response.markup,
    reply_to_message_id: ctx.message?.message_id,
  });
}

async function loadWordDefinition(
  ctx: AppContextType,
  palabra: string | undefined,
  acepcionIndex: number,
) {
  if (!palabra) {
    await ctx.reply("Por favor, introduce una palabra");
    return null;
  }

  const result = await fetchWordDefinition(ctx, palabra, acepcionIndex);
  if (!result || "sugerencias" in result) {
    await replyNotFound(ctx, palabra, result?.sugerencias);
    return null;
  }

  return { result, palabra };
}

async function replyWithWord({
  ctx,
  palabra,
  acepcionIndex,
  page = 0,
  edit,
  editInlineMessageId,
}: {
  ctx: AppContextType;
  palabra: string | undefined;
  acepcionIndex: number;
  page?: number;
  edit?: boolean;
  editInlineMessageId?: string;
}) {
  const loaded = await loadWordDefinition(ctx, palabra, acepcionIndex);
  if (!loaded) return;
  const { result, palabra: wordQuery } = loaded;

  const { word, definiciones, etimologia, url, more, acepciones } = result;

  const definitionPages = paginateWordDefinitionResponse({
    word,
    etimologia,
    definiciones,
    url,
    render: ctx.renderReactText,
  });
  const definitionPage = Math.min(Math.max(page, 0), definitionPages.length - 1);
  const htmlContent = definitionPages[definitionPage]!;

  let reply_markup: InlineKeyboard | undefined;

  if (acepciones.length > 1) {
    reply_markup ??= new InlineKeyboard();
    reply_markup.row();
    acepciones.forEach((acepcion, index) => {
      reply_markup!.text(
        `${acepcion}${index === acepcionIndex ? " ✅" : ""}`,
        makeKeyboardCallbackQuery(RAE_CALLBACK, {
          acepcion: index,
          palabra: wordQuery,
          edit: true,
        }),
      );
    });
  }

  if (more.length) {
    reply_markup ??= new InlineKeyboard();
    reply_markup.row();
    reply_markup = reply_markup.text(
      "Ver más",
      makeKeyboardCallbackQuery(RAE_MORE_CALLBACK, {
        acepcion: acepcionIndex,
        palabra: wordQuery,
      }),
    );
  }

  if (definitionPages.length > 1) {
    const pagination = createInlineKeyboardPagination(
      acepcionIndex,
      definitionPage,
      wordQuery,
      definitionPages.length,
      { back: false },
    );
    if (reply_markup) {
      reply_markup.inline_keyboard.push(...pagination.inline_keyboard);
    } else {
      reply_markup = pagination;
    }
  }

  const commonOptions = {
    parse_mode: "HTML",
    link_preview_options: {
      is_disabled: true,
    },
    reply_markup,
  } as const;

  if (editInlineMessageId) {
    await ignoreMessageNotModified(
      ctx.api.editMessageTextInline(editInlineMessageId, htmlContent, commonOptions),
    );
  } else if (edit) {
    if (ctx.callbackQuery?.message) {
      await ignoreMessageNotModified(
        ctx.callbackQuery.message.editText(htmlContent, commonOptions),
      );
    }
  } else {
    await ctx.reply(htmlContent, {
      ...commonOptions,
      reply_to_message_id: ctx.message?.message_id,
    });
  }
}

const PAGE_SIZE = 10;

async function replyMore(
  ctx: AppContextType,
  acepcionIndex: number,
  page: number,
  palabra: string | undefined,
  isEdit: boolean,
) {
  const loaded = await loadWordDefinition(ctx, palabra, acepcionIndex);
  if (!loaded) return;
  const { result, palabra: wordQuery } = loaded;

  const { more } = result;
  const pageCount = Math.ceil(more.length / PAGE_SIZE);
  const safePage = Math.min(Math.max(page, 0), Math.max(pageCount - 1, 0));
  const inline_keyboard = createInlineKeyboardPagination(
    acepcionIndex,
    safePage,
    wordQuery,
    pageCount,
  );

  if (isEdit) {
    if (ctx.callbackQuery?.message) {
      await ignoreMessageNotModified(
        ctx.editMessageTextWithReact(
          ctx.callbackQuery.message,
          <MoreContent more={more} page={safePage} pageCount={pageCount} />,
          {
            parse_mode: "HTML",
            reply_markup: inline_keyboard,
            link_preview_options: { is_disabled: true },
          },
        ),
      );
    }
  } else {
    await ctx.replyWithReact(<MoreContent more={more} page={safePage} pageCount={pageCount} />, {
      reply_to_message_id: ctx.callbackQuery?.message?.message_id,
      link_preview_options: { is_disabled: true },
      reply_markup: inline_keyboard,
    });
  }
}

const MoreContent = ({
  more,
  page,
  pageCount,
}: {
  more: {
    title: ReactNode;
    acepciones: ReactNode[];
  }[];
  page: number;
  pageCount: number;
}) => {
  const start = page * PAGE_SIZE;
  const end = start + PAGE_SIZE;
  return (
    <>
      {more.slice(start, end).map(({ title, acepciones }, index) => (
        <Fragment key={index}>
          <b>{title}</b>
          {acepciones.map((acepcion, aindex) => (
            <Fragment key={aindex}>
              {"\n"}
              {acepcion}
            </Fragment>
          ))}
          {"\n\n"}
        </Fragment>
      ))}

      {pageCount > 1 && (
        <i>
          {page + 1}/{pageCount}
        </i>
      )}
    </>
  );
};
