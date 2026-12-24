import manifest from "$manifest";
import { sample } from "@std/random";
import { Composer } from "grammy";
import type { Bot } from "grammy";

import type { AppContextType } from "../context.ts";
import type { CommandConfig } from "./command-types.ts";
import { codeBlock } from "./helpers/markdown.ts";
import { errorBoundary } from "./middlewares/error-handler.middleware.tsx";

export const setupCommands = async (bot: Bot<AppContextType>, author: string) => {
  const configs: CommandConfig[] = [
    {
      name: "about",
      description: "About the bot",
      command: (ctx) => ctx.reply("Author: @" + author),
    },
    {
      name: "end",
      description: "End the bot",
      command: async (ctx) => {
        await ctx.sessionManager.clean();
        await ctx.reply("Bye");
      },
    },
    ...(await loadCommandConfigs()),
  ];

  configs.push(
    {
      name: "help",
      description: "Show help",
      command: (ctx) =>
        ctx.reply(
          configs
            .filter((config) => !config.hidden)
            .map((config) => `/${config.name} - ${config.description}`)
            .join("\n"),
        ),
    },
    {
      name: "buildinfo",
      description: "Show build info",
      ownerOnly: true,
      hidden: true,
      command: (ctx) =>
        ctx.reply(
          "Build info:\n" + codeBlock(JSON.stringify(manifest.buildMetadata, null, 2), "json"),
          { parse_mode: "MarkdownV2" },
        ),
    },
    {
      name: "updatecommands",
      description: "Update Telegram commands",
      ownerOnly: true,
      hidden: true,
      command: async (ctx) => {
        await updateCommands(bot, configs);
        await ctx.reply("Commands updated");
      },
    },
  );

  const composer = new Composer<AppContextType>();

  for (const config of configs) {
    if (config.command) {
      const handler = config.command;
      composer.command(
        config.name,
        config.ownerOnly
          ? async (ctx, next) => {
              if (!ctx.isOwner) return next();
              return await handler(ctx, next);
            }
          : handler,
      );
    }
    await config.setup?.(composer, bot);
  }

  miscellaneousCommands(composer);

  bot.errorBoundary(errorBoundary).use(composer);
};

async function loadCommandConfigs(): Promise<CommandConfig[]> {
  const configs: CommandConfig[] = [];

  for (const commandModule of Object.values(manifest.commands)) {
    const command = await commandModule();
    if (Array.isArray(command.config)) {
      configs.push(...command.config);
    } else {
      configs.push(command.config);
    }
  }

  return configs;
}

function updateCommands(bot: Bot<AppContextType>, configs: CommandConfig[]) {
  return bot.api.setMyCommands(
    configs
      .filter((command) => !command.hidden)
      .map((command) => ({
        command: command.name,
        description: command.description || "",
      })),
  );
}

function miscellaneousCommands(composer: Composer<AppContextType>) {
  composer.on("message:text").hears(/xd|(js)+|(ha(ha)+)/i, async (ctx) => {
    await ctx.reply("xD", { reply_to_message_id: ctx.message.message_id });
  });

  composer.on("message:photo", async (ctx) => {
    const reactions = [
      {
        emoji: "👍" as const,
        text: "¡Qué bien! 👍",
      },
      {
        emoji: "👎" as const,
        text: "¡Vaya! 😔",
      },
      {
        emoji: "😍" as const,
        text: "¡Qué bonito! 😍",
      },
      {
        emoji: "😍" as const,
        text: "¡Qué foto tan bonita! 😍",
      },
      {
        emoji: "😡" as const,
        text: "¡Oh no! 😡",
      },
      {
        emoji: "😁" as const,
        text: "¡Qué risa! 😂",
      },
      {
        emoji: "🤔" as const,
        text: "¡Qué interesante! 🤔",
      },
    ];

    const { emoji, text } = sample(reactions)!;
    await Promise.all([ctx.react(emoji), ctx.reply(text)]);
  });

  composer.on("edited_message", (ctx) =>
    ctx.reply("Ajá! Uldepasao! Editaste eto!", {
      reply_to_message_id: ctx.msg.message_id,
    }),
  );
}
