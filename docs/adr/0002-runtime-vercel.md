# ADR 0002 — Vercel Functions (Node.js) + Upstash Redis como runtime canónico

- **Estado:** aceptada
- **Fecha:** 2026-12-23
- **Contexto:** Migración desde Deno Deploy (`main`) hacia Vercel (`vercel`, [#7](https://github.com/davbrito/davibot/issues/7))
- **Reemplaza a:** [ADR 0001](0001-runtime-deno-cloudflare-en-pausa.md)

## Contexto

Deno anunció su unión a Cloudflare y el cierre de Deno Deploy (~9 de abril de 2027), con fin de
mantenimiento del runtime Deno un año después.

La alternativa evaluada anteriormente en la rama `cloudflare-worker` sigue descartada porque
`dle.rae.es` responde `403` (`cf-mitigated: challenge`) desde Cloudflare Workers (ADR 0001).

En los spikes de la Fase 0 sobre Vercel Functions (Node.js) se validó que:

- `dle.rae.es` responde `200` sin challenge desde `fra1` (Fráncfort), `cdg1` e `iad1`.
- `cheerio` replica 13/13 fixtures reales de RAE con menor peso que alternativas DOM completas.
- Upstash Redis (integración de Vercel en `fra1`) cubre `unstorage` (sesiones, admin IDs,
  `bot-info`, suscripciones XKCD) y `RaeCache` (una clave por palabra con TTL de 24 h).
- El webhook de Telegram + `waitUntil` de `@vercel/functions` y Vercel Schedules (`America/Caracas`)
  operan dentro de los límites del plan Hobby.

## Decisión

- Adoptar **Vercel Functions con Node.js 26.x** (`fra1`, preset Hono con `src/index.ts` y bundle
  `tsdown`) como runtime canónico de producción.
- Usar **Upstash Redis** vía `unstorage` y `@upstash/redis` como reemplazo de Deno KV.
- Usar **Vercel Schedules** (`vercel.json`) sobre `GET /api/cron/xkcd` protegido con `CRON_SECRET` y
  control de duplicados diario en Redis (`cron:xkcd:last_run`) en lugar de `Deno.cron`.
- Usar `pnpm`, TypeScript, Vitest, `oxlint` y `oxfmt` como tooling estándar del repositorio.
- Mantener la rama `cloudflare-worker` archivada como referencia histórica sin borrarla.

## Consecuencias

- Se elimina la dependencia de Deno Deploy y Deno KV en producción y en el código de runtime.
- El despliegue queda acoplado al preset Hono de Vercel, `waitUntil` de `@vercel/functions` y
  Upstash Redis, aunque la lógica de aplicación y el servidor Hono permanecen desacoplados para
  ejecución local (`pnpm dev` / `pnpm dev:webhook`).
- Durante la transición se conserva el deployment de Deno Deploy intacto al menos 2 semanas como
  plan de rollback.
