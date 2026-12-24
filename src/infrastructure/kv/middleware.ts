import type { Context, MiddlewareFn } from "grammy";

import { DbContext } from "./dbcontext.ts";

export type DbFlavor<C extends Context> = C & {
  db: DbContext;
};

export function withDb<C extends Context>(
  getDb: () => DbContext = () => DbContext.connect(),
): MiddlewareFn<DbFlavor<C>> {
  return async (ctx, next) => {
    ctx.db = getDb();
    return await next();
  };
}
