import { retrieveWordDefinitionUsecase } from "$application/usecases/retrieve-word-definition.usecase.tsx";
import {
  createInlineKeyboardPagination,
  makeKeyboardCallbackQuery,
  readKeyboardCallbackQuery,
} from "$infrastructure/helpers/keyboard.ts";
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
      ? { text: "No se encontraron resultados", start_parameter: "rae" }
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
  if (!palabra) {
    await ctx.reply("Por favor, introduce una palabra");
    return;
  }

  const result = await retrieveWordDefinitionUsecase({
    db: ctx.db,
    palabra,
    botUserName: ctx.me.username ?? "",
    acepcionIndex,
  });

  if (!result || result.sugerencias) {
    const response = createWordNotFoundResponse(palabra, result?.sugerencias);

    await ctx.replyWithReact(response.content, {
      reply_markup: response.markup,
      reply_to_message_id: ctx.message?.message_id,
    });
    return;
  }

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
        makeKeyboardCallbackQuery("rae", {
          acepcion: index,
          palabra: palabra,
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
      makeKeyboardCallbackQuery("rae-more", {
        acepcion: acepcionIndex,
        palabra,
      }),
    );
  }

  if (definitionPages.length > 1) {
    const pagination = createInlineKeyboardPagination(
      acepcionIndex,
      definitionPage,
      palabra,
      definitionPages.length,
      { command: "rae", back: false },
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
  if (!palabra) {
    await ctx.reply("Por favor, introduce una palabra");
    return;
  }

  const result = await retrieveWordDefinitionUsecase({
    db: ctx.db,
    palabra,
    botUserName: ctx.me.username ?? "",
    acepcionIndex,
  });

  if (!result) {
    await ctx.reply("No se ha encontrado la palabra");
    return;
  }

  const { more } = result;

  const pageCount = Math.ceil((more?.length ?? 0) / PAGE_SIZE);

  const inline_keyboard = createInlineKeyboardPagination(acepcionIndex, page, palabra, pageCount);

  if (isEdit) {
    if (ctx.callbackQuery?.message) {
      await ignoreMessageNotModified(
        ctx.editMessageTextWithReact(
          ctx.callbackQuery.message,
          <MoreContent more={more} page={page} pageCount={pageCount} />,
          {
            parse_mode: "HTML",
            reply_markup: inline_keyboard,
            link_preview_options: { is_disabled: true },
          },
        ),
      );
    }
  } else {
    await ctx.replyWithReact(<MoreContent more={more} page={page} pageCount={pageCount} />, {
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
  more:
    | {
        title: ReactNode;
        acepciones: ReactNode[];
      }[]
    | undefined;
  page: number;
  pageCount: number;
}) => {
  const start = page * PAGE_SIZE;
  const end = start + PAGE_SIZE;
  return (
    <>
      {more?.slice(start, end)?.map(({ title, acepciones }, index) => (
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
