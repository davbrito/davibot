import { getXkcdUsecase } from "$application/usecases/get-xkcd.usecase.ts";
import type { DbContext } from "$infrastructure/kv/dbcontext.ts";
import { XkcdRepository } from "$infrastructure/repositories/xkcd.repository.ts";
import type { Api, RawApi } from "grammy";
import { renderToStaticMarkup } from "react-dom/server";

import { createXkcdResponse } from "../helpers/xkcd-response.helper.tsx";

export async function dailyXkcdJobHandler(db: DbContext, api: Api<RawApi>): Promise<number> {
  const xkcdRepository = new XkcdRepository();

  const comic = await getXkcdUsecase({ text: "current", xkcdRepository });
  const response = createXkcdResponse(comic);

  let count = 0;

  for await (const chatId of db.xkcdSubscription.getSubscribedChatIds()) {
    await api.sendPhoto(String(chatId), response.image, {
      caption: renderToStaticMarkup(response.caption),
      parse_mode: "HTML",
    });
    count++;
  }

  console.log(`Sent ${count} XKCD updates.`);
  return count;
}
