import * as path from "node:path";
import * as url from "node:url";

export const projectRoot = path.dirname(path.dirname(url.fileURLToPath(import.meta.url)));
export const sourcePath = path.join(projectRoot, "src");
export const manifestPath = path.join(projectRoot, "manifest.gen.ts");
