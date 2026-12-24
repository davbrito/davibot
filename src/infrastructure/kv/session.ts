import type { SessionData } from "$application/services/session-data.ts";
import type { Enhance } from "grammy";
import type { Storage } from "unstorage";

import { SESSION_PREFIX, sessionIdFromKey, sessionKey } from "./keys.ts";
import { listKVPairs } from "./storage.ts";

export type InternalSessionData = Enhance<SessionData>;

export class SessionRepository {
  constructor(private readonly kv: Storage) {}

  async getSessionRaw(key: string): Promise<InternalSessionData | undefined> {
    const data = await this.kv.getItem<InternalSessionData>(sessionKey(key));
    return data ?? undefined;
  }

  async setSession(key: string, value: InternalSessionData): Promise<void> {
    await this.kv.setItem(sessionKey(key), value);
  }

  async deleteSession(key: string): Promise<void> {
    await this.kv.removeItem(sessionKey(key));
  }

  async *listSessionsRaw(): AsyncIterable<[string, InternalSessionData]> {
    for await (const [key, value] of listKVPairs<InternalSessionData>(this.kv, SESSION_PREFIX)) {
      yield [sessionIdFromKey(key), value];
    }
  }
}
