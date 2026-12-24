import type { CommandConfig } from "../command-types.ts";
import {
  raeCallbackQueryHandler,
  raeChosenInlineResultHandler,
  raeCommandHandler,
  raeInlineQueryHandler,
  raeMoreCallbackQueryHandler,
} from "../handlers/rae.handler.tsx";
import { RAE_CALLBACK, RAE_INLINE_PREFIX, RAE_MORE_CALLBACK } from "../helpers/rae-protocol.ts";

export const config: CommandConfig = {
  name: RAE_CALLBACK,
  description: "Busca una palabra en la RAE",
  command: raeCommandHandler,
  setup(composer) {
    composer.callbackQuery(new RegExp(`^${RAE_MORE_CALLBACK} (.+)$`), raeMoreCallbackQueryHandler);
    composer.callbackQuery(new RegExp(`^${RAE_CALLBACK} (.+)$`), raeCallbackQueryHandler);
    composer.inlineQuery(new RegExp(`${RAE_CALLBACK} (.+)`), raeInlineQueryHandler);
    composer.chosenInlineResult(
      new RegExp(`^${RAE_INLINE_PREFIX}(.+)$`),
      raeChosenInlineResultHandler,
    );
  },
};
