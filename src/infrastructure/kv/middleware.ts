import type { Context, MiddlewareFn } from "grammy";

import { type DbContext, db } from "./dbcontext.ts";

export type DbFlavor<C extends Context> = C & {
  db: DbContext;
};

export function withDb<C extends Context>(
  getDb: () => DbContext = () => db,
): MiddlewareFn<DbFlavor<C>> {
  return async (ctx, next) => {
    ctx.db = getDb();
    return await next();
  };
}
