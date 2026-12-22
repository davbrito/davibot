# Deployment

The Vercel entry point is `api/index.ts` (Node.js 26, region `fra1`). `vercel.json` routes HTTP
requests through Hono and schedules the daily XKCD job at 09:00 in `America/Caracas`.

## Environment variables

Configure these variables in the Vercel project:

- `BOT_TOKEN`, `BOT_SECRET`, and `AUTHOR`
- `CRON_SECRET`, used to authorize the scheduled request
- `KV_REST_API_URL` and `KV_REST_API_TOKEN` (or the equivalent `UPSTASH_REDIS_REST_*` variables)

`DEBUG=true` exposes `GET /dict?word=casa` only outside the Vercel production environment.

## HTTP routes

- `POST /`: Telegram webhook updates
- `POST /webhook`: set the Telegram webhook; requires `x-webhook-secret` and a JSON body such as
  `{"url":"https://your-deployment.example/"}`.
- `POST /cache/flush`: clear the RAE cache; requires `{"secret":"<BOT_SECRET>"}`.
- `GET /api/cron/xkcd`: scheduled job; requires `Authorization: Bearer <CRON_SECRET>`.

The cron route records the last successful Caracas calendar date in Redis, so retries on the same
day do not send the comic twice.

## Data migration

Export production Deno KV to JSON, excluding the disposable RAE HTML cache:

```sh
DENO_KV_URL="https://api.deno.com/v2/databases/<Database ID>/connect" \
DENO_KV_ACCESS_TOKEN="<token>" \
pnpm export-kv deno-kv-export.json
```

Then import into the Upstash Redis configured in `.env`:

```sh
pnpm migrate-kv deno-kv-export.json
```

The importer is idempotent and normalizes legacy numeric XKCD subscription keys. Keep the export
file private and out of git; `deno-kv-export*.json` is ignored.

## Local development

Copy `.env.example` to `.env` and fill in the bot and Upstash credentials. Run long polling with
`pnpm dev`, or start the local Hono HTTP server with:

```sh
pnpm dev:webhook
```

The HTTP server listens on port `3000` by default (or `PORT` if set). `WEBHOOK_MODE=true` is set by
the script; `DEBUG=true` can enable the dictionary preview locally.

## Checks

```sh
pnpm manifest
pnpm typecheck
pnpm lint
pnpm fmt:check
pnpm test
```
