import type { CommandConfig } from "../command-types.ts";
import { bold } from "../helpers/markdown.ts";

export const config: CommandConfig = {
  name: "start",
  description: "Start the bot",
  command: async (ctx) => {
    const msg = await ctx.reply("Hi! Tell me your name! Please", {
      reply_markup: { force_reply: true },
    });
    await ctx.sessionManager.hi.setHiRequest(msg);
  },
  setup(composer) {
    composer
      .on("message:text")
      .filter((ctx) => ctx.sessionManager.hi.isHiRequestReply(ctx.message))
      .use(async (ctx) => {
        await ctx.reply(`Hello ${bold(ctx.message.text ?? "")}`, {
          parse_mode: "MarkdownV2",
        });
        await ctx.sessionManager.hi.removeHiRequest(ctx.message);
      });
  },
};
