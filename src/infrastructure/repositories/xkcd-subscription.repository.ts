import type { DbContext } from "../kv/dbcontext.ts";

const PREFIX = "xkcd_subscription:";

export class XkcdSubscriptionRepository {
  constructor(private readonly db: DbContext) {}

  async toggleSubscription(chatId: number): Promise<boolean> {
    const key = `${PREFIX}${chatId}`;
    const previous = (await this.db.kv.getItem<boolean>(key)) ?? false;
    const subscribed = !previous;
    await this.db.kv.setItem(key, subscribed);
    return subscribed;
  }

  async *getSubscribedChatIds() {
    for await (const [key, value] of this.db.listKVPairs<boolean>(PREFIX)) {
      if (!value) continue;
      const chatId = Number.parseInt(key.slice(PREFIX.length), 10);
      if (Number.isNaN(chatId)) continue;
      yield chatId;
    }
  }
}
