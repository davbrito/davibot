import type { BotError, NextFunction } from "grammy";
import type { ReactNode } from "react";

import { debugEnabled } from "../../config.ts";
import type { AppContextType } from "../../context.ts";
import { UpstreamUnavailableError } from "../../errors.ts";
import { notifyAdmin } from "../../infrastructure/helpers/notify-admin.ts";
import { isMessageNotModifiedError } from "../../infrastructure/helpers/telegram-errors.ts";

export async function errorBoundary(error: BotError<AppContextType>, _next: NextFunction) {
  const { ctx } = error;

  // Upstream outages (e.g. dle.rae.es replying with a Cloudflare challenge) are
  // expected operational conditions, not bugs, but they still warrant a ping to
  // the admin. `RaeRepository` already logged the details; here we notify and
  // answer the user politely instead of with the generic failure message.
  if (error.error instanceof UpstreamUnavailableError) {
    await notifyAdmin({
      api: ctx.api,
      adminNotifier: ctx.db.adminNotifier,
      context: "errorBoundary",
      error: error.error,
    });

    if (ctx.message) {
      await ctx.replyWithReact(<UpstreamErrorMessage error={error.error} />);
    } else if (ctx.callbackQuery) {
      await ctx
        .answerCallbackQuery({
          text: "La RAE no responde ahora mismo. Inténtalo de nuevo en unos minutos.",
          show_alert: true,
        })
        .catch(() => {});
    } else if (ctx.inlineQuery) {
      await ctx.inlineQuery.answer([], { cache_time: 0 }).catch(() => {});
    }
    return;
  }

  // Telegram rejects edits where the text and keyboard are unchanged. This is
  // a harmless no-op from repeated taps on the current pagination button.
  if (isMessageNotModifiedError(error.error)) return;

  console.error("Error occurred:", error);

  await notifyAdmin({
    api: ctx.api,
    adminNotifier: ctx.db.adminNotifier,
    context: "errorBoundary",
    error,
  });

  // solo si es mensaje
  if (ctx.message) {
    await ctx.replyWithReact(<ErrorMessage error={error} />);
  }
}

function UpstreamErrorMessage({ error }: { error: UpstreamUnavailableError }): ReactNode {
  return (
    <>
      {"No he podido consultar la RAE ahora mismo. Vuelve a intentarlo en unos minutos."}
      {debugEnabled ? <pre>{error.message}</pre> : null}
    </>
  );
}

function ErrorMessage({ error }: { error: unknown }): ReactNode {
  return (
    <>
      {"Your request could not be completed. Please try again later."}
      {"\n"}
      {"If the problem persists, please contact the bot owner."}
      {debugEnabled ? <pre>{(error as Error).message}</pre> : null}
    </>
  );
}
