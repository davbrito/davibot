import type { CommandConfig } from "../command-types.ts";
import { qrCommandHandler } from "../handlers/qr.handler.ts";

export const config: CommandConfig = {
  name: "qr",
  description: "Generates a QR code from the given text",
  command: qrCommandHandler,
};
