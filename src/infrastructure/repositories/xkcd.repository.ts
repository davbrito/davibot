import * as xkcd from "$apis/xkcd/index.ts";
import type { XkcdSource } from "$application/services/xkcd.ts";

const randomXkcdUrl = "https://c.xkcd.com/random/comic/";

type XkcdApiResult =
  | Awaited<ReturnType<typeof xkcd.getComic>>
  | Awaited<ReturnType<typeof xkcd.getComicById>>;

function unwrapComic(result: XkcdApiResult) {
  if ("error" in result) {
    const { response, error } = result;
    throw new Error(
      `Failed to retrieve XKCD comic: ${String(
        error,
      )}\nResponse: ${response?.status} ${response?.statusText}`,
    );
  }

  const comic = result.data;
  return {
    img: comic.img,
    title: comic.title,
    alt: comic.alt,
    num: comic.num,
    year: comic.year,
    month: comic.month,
    day: comic.day,
  };
}

export class XkcdRepository implements XkcdSource {
  async getCurrent() {
    return unwrapComic(await xkcd.getComic());
  }

  async get(id: number) {
    return unwrapComic(
      await xkcd.getComicById({
        path: { id },
      }),
    );
  }

  async getRandom() {
    const id = await fetch(randomXkcdUrl, {
      redirect: "manual",
    }).then((res) => {
      res.body?.cancel();
      const location = res.headers.get("Location");
      const id = location && /https?:\/\/xkcd\.com\/(\d+)\//.exec(location)?.[1];
      if (!id) throw new Error("Could not get random xkcd comic");
      return Number(id);
    });
    return await this.get(id);
  }
}
