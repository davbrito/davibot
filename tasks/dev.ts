import "dotenv/config";
import * as fs from "node:fs";
import * as path from "node:path";

import * as prettier from "prettier";

import packageJson from "../package.json" with { type: "json" };
import { generateApis } from "./apis.ts";
import { manifestPath, sourcePath } from "./constants.ts";

async function createConfigsManifest(): Promise<string> {
  const commandsPath = path.join(sourcePath, "interfaces", "commands");

  const commandFiles = fs
    .globSync(["*.{ts,tsx}", "*/index.{ts,tsx}"], {
      cwd: commandsPath,
    })
    .filter((file) => !/\.test\.(ts|tsx)$/.test(file))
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

  return `
    import type { ManifestSchema } from "./src/manifest.ts";

    const manifest = {
        commands: {
            ${commandEntries.join(",\n")}
        },
        buildMetadata: ${JSON.stringify(buildMetadata)}
    } satisfies ManifestSchema;

    export default manifest;
  `;
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
});

await Promise.all([generateManifestFile(), generateApis()]);

async function generateManifestFile(): Promise<void> {
  const source = await createConfigsManifest();
  const code = await prettier.format(source, { parser: "typescript" });
  fs.writeFileSync(manifestPath, code, { encoding: "utf-8" });
}
