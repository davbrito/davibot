import type { CommandConfig } from "../command-types.ts";
import codeCommandHandler from "../handlers/code.handler.tsx";

export const config: CommandConfig = {
  name: "code",
  description: "Show code",
  command: codeCommandHandler,
};
