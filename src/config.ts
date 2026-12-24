import { z } from "zod";

const env = parseEnv(
  z.object({
    AUTHOR: z.string({ error: "AUTHOR is required" }).nonempty(),
    BOT_TOKEN: z.string({ error: "BOT_TOKEN is required" }).nonempty(),
    BOT_SECRET: z.string().optional(),
    CRON_SECRET: z.string().optional(),
    WEBHOOK_MODE: z.stringbool().default(false),
    DEBUG: z.stringbool().default(false),
  }),
);

export const AUTHOR = env.AUTHOR;
export const BOT_SECRET = env.BOT_SECRET;
export const BOT_TOKEN = env.BOT_TOKEN;
export const CRON_SECRET = env.CRON_SECRET;
const DEBUG = env.DEBUG;

const isVercel = Boolean(process.env.VERCEL);
const isProduction = process.env.VERCEL_ENV === "production";
export const debugEnabled = DEBUG && !isProduction;
export const runAsWebhook = isVercel || env.WEBHOOK_MODE;

function parseEnv<T extends z.core.$ZodType>(schema: T): z.core.output<T> {
  const result = z.safeParse(schema, process.env);

  if (result.success) return result.data;

  const error = result.error;
  console.error("Invalid environment variables:\n", z.prettifyError(error));
  process.exit(1);
}
