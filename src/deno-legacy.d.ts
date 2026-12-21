/**
 * Temporary types for the Deno APIs still used before phases 2 and 3 replace
 * Deno KV and `Deno.serve`/`Deno.cron` with Upstash Redis and Vercel Functions.
 * Remove this file once no `Deno.*` references remain.
 */
declare namespace Deno {
  type KvKeyPart = string | number | bigint | boolean | Uint8Array;
  type KvKey = readonly KvKeyPart[];

  interface KvEntry<T> {
    key: KvKey;
    value: T;
    versionstamp: string;
  }

  interface KvEntryMaybe<T> {
    key: KvKey;
    value: T | null;
    versionstamp: string | null;
  }

  interface KvCommitResult {
    ok: true;
    versionstamp: string;
  }

  interface KvCommitError {
    ok: false;
  }

  type KvCommitResultOrError = KvCommitResult | KvCommitError;

  interface KvListSelector {
    prefix?: KvKey;
    start?: KvKey;
    end?: KvKey;
  }

  interface AtomicOperation {
    check(...entries: KvEntryMaybe<unknown>[]): this;
    set(key: KvKey, value: unknown, options?: { expireIn?: number }): this;
    delete(key: KvKey): this;
    commit(): Promise<KvCommitResultOrError>;
  }

  interface Kv {
    get<T>(key: KvKey): Promise<KvEntryMaybe<T>>;
    set<T>(key: KvKey, value: T, options?: { expireIn?: number }): Promise<KvCommitResult>;
    delete(key: KvKey): Promise<void>;
    list<T>(selector?: KvListSelector): AsyncIterable<KvEntry<T>>;
    atomic(): AtomicOperation;
    close(): void;
  }

  function openKv(path?: string): Promise<Kv>;

  interface NetAddr {
    transport: "tcp" | "udp";
    hostname: string;
    port: number;
  }

  interface ServeHandlerInfo<Addr extends NetAddr = NetAddr> {
    remoteAddr: Addr;
    completed: Promise<void>;
  }

  interface ServeInit<Addr extends NetAddr = NetAddr> {
    handler: (request: Request, info: ServeHandlerInfo<Addr>) => Response | Promise<Response>;
    onListen?: (localAddr: Addr) => void;
    port?: number;
    hostname?: string;
    signal?: AbortSignal;
  }

  interface HttpServer<Addr extends NetAddr = NetAddr> {
    readonly finished: Promise<void>;
    shutdown(): Promise<void>;
    ref(): void;
    unref(): void;
    readonly addr: Addr;
  }

  function serve<Addr extends NetAddr = NetAddr>(options: ServeInit<Addr>): HttpServer<Addr>;

  function cron(name: string, schedule: string, handler: () => void | Promise<void>): void;
}
