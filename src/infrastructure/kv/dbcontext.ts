import type { Storage } from "unstorage";

import { AdminNotifierRepository } from "../repositories/admin-notifier.repository.ts";
import { RaeRepository } from "../repositories/rae-html.repository.ts";
import { XkcdSubscriptionRepository } from "../repositories/xkcd-subscription.repository.ts";
import { BotInfoRepository } from "./bot-info.ts";
import type { RaeCache } from "./rae-cache.ts";
import { SessionRepository } from "./session.ts";
import { raeCache, storage } from "./storage.ts";

export class DbContext {
  readonly adminNotifier: AdminNotifierRepository;
  readonly botInfo: BotInfoRepository;
  readonly rae: RaeRepository;
  readonly session: SessionRepository;
  readonly xkcdSubscription: XkcdSubscriptionRepository;

  constructor(
    readonly kv: Storage,
    readonly raeCache: RaeCache,
  ) {
    this.adminNotifier = new AdminNotifierRepository(kv);
    this.botInfo = new BotInfoRepository(kv);
    this.rae = new RaeRepository(raeCache);
    this.session = new SessionRepository(kv);
    this.xkcdSubscription = new XkcdSubscriptionRepository(kv);
  }
}

export const db = new DbContext(storage, raeCache);
