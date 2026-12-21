/**
 * Temporary types for the Deno APIs still used before phase 3 replaces
 * `Deno.serve`/`Deno.cron` with Vercel Functions and `@vercel/functions`.
 * Remove this file once no `Deno.*` references remain.
 */
declare namespace Deno {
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
