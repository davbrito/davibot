# Deployment

The Vercel project must use the **Hono** Framework Preset. The entry point is `src/index.ts`
(Node.js 26, region `fra1`), and `vercel.json` schedules the daily XKCD job at 09:00 in
`America/Caracas`.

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

## Serverless bundle

`pnpm build` typechecks, regenerates the manifest/APIs and bundles the Hono app with tsdown into
`dist/vercel.js` (gitignored). tsdown resolves the `$...` path aliases from `tsconfig.json` and
bundles local TS/TSX modules into a single ESM file that imports only `node_modules` dependencies.
`src/index.ts` is the Hono entry detected by Vercel: it re-exports the generated app and declares
`maxDuration`/`regions` in its `config` export. There is no `api/` directory or rewrite needed.

## Staging

Staging runs in the Vercel project `davibot-staging` at `https://davibot-staging.vercel.app`, using
the development bot `@davrito_dev_bot` and the shared Upstash Redis from the spike project. Local
staging secrets live in `.env.staging` (gitignored).

## Production

Production runs in the Vercel project `davibot` at `https://davibot.vercel.app`, using the bot
`@daviro_bot` and a dedicated Upstash Redis database (`davibotproduction`, primary region
`eu-central-1`). Production secrets live in Vercel (and locally in the gitignored
`.env.production`); keep `KV_REST_API_URL`/`KV_REST_API_TOKEN` pointed at the production database,
not the staging one.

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

## Rollback

Keep the previous Deno Deploy deployment intact for at least two weeks after cutover. To roll back,
point the Telegram webhook back to the Deno Deploy URL using `pnpm webhook -e set` (with the Deno
Deploy `WEBHOOK_URL` and the `BOT_SECRET` configured in Deno Deploy). Note that any sessions or
XKCD subscriptions created after cutover in Upstash Redis will not exist in Deno KV.

## Checks

```sh
pnpm manifest
pnpm typecheck
pnpm lint
pnpm fmt:check
pnpm test
pnpm build
```
