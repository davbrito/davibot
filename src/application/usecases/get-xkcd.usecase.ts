import type { XkcdComic, XkcdSource } from "../services/xkcd.ts";

const idRegex = /^\d+$/;

interface GetXkcdOptions {
  text: string;
  xkcdRepository: XkcdSource;
}

export async function getXkcdUsecase(options: GetXkcdOptions): Promise<XkcdComic> {
  const { text, xkcdRepository } = options;

  if (text === "current") {
    return await xkcdRepository.getCurrent();
  }

  const id = text.trim().match(idRegex)?.[0];

  if (id) {
    return await xkcdRepository.get(Number(id));
  }

  return await xkcdRepository.getRandom();
}
