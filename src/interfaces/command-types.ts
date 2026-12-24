import type { Bot, CommandContext, Composer, MiddlewareFn } from "grammy";

import type { AppContextType } from "../context.ts";

export type MaybePromise<T> = T | Promise<T>;
export type SetupFunction = (
  composer: Composer<AppContextType>,
  bot: Bot<AppContextType>,
) => MaybePromise<void>;

export interface CommandConfig {
  name: string;
  description: string;
  setup?: SetupFunction;
  command?: MiddlewareFn<CommandContext<AppContextType>>;
  ownerOnly?: boolean;
  hidden?: boolean;
}
