import type { BotFullInfo } from "grammy/types";
import type { Storage } from "unstorage";

import { BOT_INFO_KEY } from "./keys.ts";

export class BotInfoRepository {
  constructor(private readonly kv: Storage) {}

  async get() {
    return (await this.kv.getItem<BotFullInfo>(BOT_INFO_KEY)) ?? undefined;
  }

  async set(value: BotFullInfo) {
    await this.kv.setItem(BOT_INFO_KEY, value);
  }
}
