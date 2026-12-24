import type { Storage } from "unstorage";

import { ADMIN_CHAT_IDS_KEY } from "../kv/keys.ts";

export class AdminNotifierRepository {
  constructor(private readonly kv: Storage) {}

  async register(chatId: number): Promise<void> {
    const ids = await this.getIds();
    if (ids.includes(chatId)) return;
    ids.push(chatId);
    await this.kv.setItem(ADMIN_CHAT_IDS_KEY, ids);
  }

  async getIds(): Promise<number[]> {
    return (await this.kv.getItem<number[]>(ADMIN_CHAT_IDS_KEY)) ?? [];
  }
}
