import type { Storage } from "unstorage";

import { AdminNotifierRepository } from "../repositories/admin-notifier.repository.ts";
import { RaeRepository } from "../repositories/rae-html.repository.ts";
import { XkcdSubscriptionRepository } from "../repositories/xkcd-subscription.repository.ts";
import { BotInfoRepository } from "./bot-info.ts";
import type { RaeCache } from "./rae-cache.ts";
import { SessionRepository } from "./session.ts";
import { getRaeCache, getStorage } from "./storage.ts";

export class DbContext {
  readonly adminNotifier = new AdminNotifierRepository(this);
  readonly botInfo = new BotInfoRepository(this);
  readonly rae = new RaeRepository(this);
  readonly session = new SessionRepository(this);
  readonly xkcdSubscription = new XkcdSubscriptionRepository(this);

  constructor(
    readonly kv: Storage,
    readonly raeCache: RaeCache,
  ) {}

  static async connect() {
    return new DbContext(getStorage(), getRaeCache());
  }

  static async use<T>(callback: (db: DbContext) => T | Promise<T>): Promise<T> {
    using db = await DbContext.connect();
    return await callback(db);
  }

  [Symbol.dispose]() {
    // Clients are cached at module scope and shared between requests.
  }

  async *listKVKeys(prefix: string) {
    for (const name of await this.kv.getKeys(prefix)) {
      yield name;
    }
  }

  async *listKVPairs<Value>(prefix: string) {
    for await (const name of this.listKVKeys(prefix)) {
      const value = await this.kv.getItem<Value>(name);
      if (value != null) {
        yield [name, value] as const;
      }
    }
  }
}
