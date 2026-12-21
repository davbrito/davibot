import type { BotFullInfo } from "grammy/types";

import type { DbContext } from "./dbcontext.ts";

export class BotInfoRepository {
  constructor(public readonly db: DbContext) {}

  async get() {
    return (await this.db.kv.getItem<BotFullInfo>("bot-info")) ?? undefined;
  }

  async set(value: BotFullInfo) {
    await this.db.kv.setItem("bot-info", value);
  }
}
