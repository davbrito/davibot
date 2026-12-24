import type { CommandConfig } from "../command-types.ts";
import { jokeCommandHandler } from "../handlers/joke.handler.ts";

export const config: CommandConfig = {
  name: "joke",
  description: "Tell a joke",
  command: jokeCommandHandler,
  setup(composer) {
    composer.hears(/chiste|joke/i, jokeCommandHandler);
  },
};
