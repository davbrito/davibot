import "dotenv/config";
import * as fs from "node:fs";
import * as path from "node:path";

import { z } from "zod";

import { env } from "../lib/env.ts";
import packageJson from "../package.json" with { type: "json" };
import { generateApis } from "./apis.ts";
import { manifestPath, sourcePath } from "./constants.ts";
import { formatCode } from "./utils.ts";

const config = env({
  RESTRICTIONS: z.string().optional(),
});

async function createConfigsManifest(): Promise<string> {
  const commandsPath = path.join(sourcePath, "interfaces", "commands");

  const commandFiles = fs
    .globSync(["*.{ts,tsx}", "*/index.{ts,tsx}"], {
      cwd: commandsPath,
    })
    .sort();

  const commandEntries: string[] = [];

  for (const commandPath of commandFiles) {
    const commandPathNormalized = commandPath.split(path.sep).join("/");
    const stem = path.basename(commandPathNormalized, path.extname(commandPathNormalized));
    const commandName = stem === "index" ? path.dirname(commandPathNormalized) : stem;
    const commandValue = `() => import("$interfaces/commands/${commandPathNormalized}")`;
    commandEntries.push(`"${commandName}": ${commandValue}`);
  }

  const buildMetadata = {
    version: packageJson.version ?? "unknown",
    timestamp: new Date().toISOString(),
  };

  const restrictions = getRestrictions();
  return `
    import type { ManifestSchema, Restrictions } from "./src/manifest.ts";

    const restrictions: Restrictions | undefined = ${restrictions};

    const manifest = {
        commands: {
            ${commandEntries.join(",\n")}
        },
        restrictions,
        buildMetadata: ${JSON.stringify(buildMetadata)}
    } satisfies ManifestSchema;

    export default manifest;
  `;
}

function getRestrictions() {
  try {
    let json: string;

    if (config.RESTRICTIONS) {
      json = config.RESTRICTIONS;
    } else {
      json = fs.readFileSync(path.join(projectRoot(), "restrictions.json"), { encoding: "utf-8" });
    }

    return JSON.stringify(JSON.parse(json));
  } catch {
    return "undefined";
  }
}

function projectRoot() {
  return path.dirname(manifestPath);
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
});

await Promise.all([generateManifestFile(), generateApis()]);

async function generateManifestFile(): Promise<void> {
  const code = await createConfigsManifest().then(formatCode);
  fs.writeFileSync(manifestPath, code, { encoding: "utf-8" });
}
