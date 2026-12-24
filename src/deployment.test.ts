import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { VERCEL_REGION, XKCD_CRON_PATH, XKCD_CRON_TIMEZONE } from "./deployment.ts";

const vercelConfig = JSON.parse(
  readFileSync(new URL("../vercel.json", import.meta.url), "utf8"),
) as {
  regions: string[];
  schedules: Record<string, { path: string; timezone: string }>;
};

const indexSource = readFileSync(new URL("./index.ts", import.meta.url), "utf8");

describe("deployment contract", () => {
  it("matches the Vercel configuration", () => {
    expect(vercelConfig.regions).toContain(VERCEL_REGION);
    expect(indexSource).toContain(`regions: ["${VERCEL_REGION}"]`);

    const schedule = vercelConfig.schedules["daily-xkcd"];
    expect(schedule?.path).toBe(XKCD_CRON_PATH);
    expect(schedule?.timezone).toBe(XKCD_CRON_TIMEZONE);
  });
});
