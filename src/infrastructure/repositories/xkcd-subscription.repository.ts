import type { Storage } from "unstorage";

import {
  XKCD_SUBSCRIPTION_PREFIX,
  xkcdSubscriptionChatId,
  xkcdSubscriptionKey,
} from "../kv/keys.ts";
import { listKVPairs } from "../kv/storage.ts";

export class XkcdSubscriptionRepository {
  constructor(private readonly kv: Storage) {}

  async getSubscription(chatId: number): Promise<boolean> {
    return (await this.kv.getItem<boolean>(xkcdSubscriptionKey(chatId))) ?? false;
  }

  async setSubscription(chatId: number, subscribed: boolean): Promise<void> {
    await this.kv.setItem(xkcdSubscriptionKey(chatId), subscribed);
  }

  async toggleSubscription(chatId: number): Promise<boolean> {
    const subscribed = !(await this.getSubscription(chatId));
    await this.setSubscription(chatId, subscribed);
    return subscribed;
  }

  async mergeSubscription(chatId: number, subscribed: boolean): Promise<void> {
    const existing = await this.getSubscription(chatId);
    await this.setSubscription(chatId, existing || subscribed);
  }

  async *getSubscribedChatIds() {
    for await (const [key, value] of listKVPairs<boolean>(this.kv, XKCD_SUBSCRIPTION_PREFIX)) {
      if (!value) continue;
      const chatId = xkcdSubscriptionChatId(key);
      if (chatId === undefined) continue;
      yield chatId;
    }
  }
}
