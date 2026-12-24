import { HiSession } from "$application/services/hi-session.ts";
import { createInitialSessionData, type SessionData } from "$application/services/session-data.ts";
import { DbContext } from "$infrastructure/kv/dbcontext.ts";
import type { InternalSessionData } from "$infrastructure/kv/session.ts";
import { Composer, enhanceStorage, lazySession } from "grammy";
import type { Context, LazySessionFlavor, StorageAdapter } from "grammy";

import type { AppContextType } from "../context.ts";

export type { SessionData };

export type SessionManagerFlavor<C extends Context> = C &
  LazySessionFlavor<SessionData> & {
    sessionManager: SessionManager;
  };

export class SessionManager {
  #ctx: AppContextType;

  readonly hi = new HiSession(this);

  constructor(ctx: AppContextType) {
    this.#ctx = ctx;
  }

  async clean(): Promise<void> {
    const session = await this.#ctx.session;
    Object.assign(session, createInitialSessionData());
  }

  async use<T>(callback: (session: SessionData) => T | Promise<T>): Promise<T> {
    this.#ctx.session ??= createInitialSessionData();
    const session = await this.#ctx.session;
    return await callback(session);
  }

  static middleware(getDb: () => DbContext = () => DbContext.connect()): Composer<AppContextType> {
    // Composer#use returns the child composer, not `this`. Chaining
    // `.use(lazySession).use(...)` would return only the second middleware and
    // drop session loading/persistence, so attach both to the same composer.
    const composer = new Composer<AppContextType>();
    composer.use(
      lazySession({
        initial: () => createInitialSessionData(),
        storage: enhanceStorage({ storage: new KvAdapter(getDb) }),
      }),
    );
    composer.use((ctx, next) => {
      ctx.sessionManager = new SessionManager(ctx);
      return next();
    });
    return composer;
  }
}

class KvAdapter implements StorageAdapter<InternalSessionData> {
  constructor(private readonly getDb: () => DbContext) {}

  async read(key: string): Promise<InternalSessionData | undefined> {
    return await this.getDb().session.getSessionRaw(key);
  }

  async write(key: string, value: InternalSessionData): Promise<void> {
    await this.getDb().session.setSession(key, value);
  }

  async delete(key: string): Promise<void> {
    await this.getDb().session.deleteSession(key);
  }

  async has(key: string): Promise<boolean> {
    return (await this.read(key)) != null;
  }

  async *readAllKeys(): AsyncIterable<string> {
    for await (const [key] of this.getDb().session.listSessionsRaw()) {
      yield key;
    }
  }

  async *readAllValues(): AsyncIterable<InternalSessionData> {
    for await (const [, value] of this.getDb().session.listSessionsRaw()) {
      yield value;
    }
  }

  async *readAllEntries(): AsyncIterable<[key: string, value: InternalSessionData]> {
    yield* this.getDb().session.listSessionsRaw();
  }
}
