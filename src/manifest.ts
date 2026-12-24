import type { CommandConfig } from "$interfaces/command-types.ts";

type SetupFunction<T> = () => Promise<T> | T;

interface CommandModule {
  config: CommandConfig | CommandConfig[];
}

export interface ManifestSchema {
  commands: {
    [key: string]: SetupFunction<CommandModule>;
  };
  buildMetadata?: Record<string, unknown>;
}
