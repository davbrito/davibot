import { describe, expect, it, vi } from "vitest";

import type { XkcdComic, XkcdSource } from "../services/xkcd.ts";
import { getXkcdUsecase } from "./get-xkcd.usecase.ts";

const comic: XkcdComic = { num: 1, title: "Example", img: "https://example.com/1.png" };

function createSource(): XkcdSource {
  return {
    getCurrent: vi.fn().mockResolvedValue(comic),
    get: vi.fn().mockResolvedValue(comic),
    getRandom: vi.fn().mockResolvedValue(comic),
  };
}

describe("getXkcdUsecase", () => {
  it("routes current, numeric and random requests", async () => {
    const source = createSource();

    await expect(getXkcdUsecase({ text: "current", xkcdRepository: source })).resolves.toEqual(
      comic,
    );
    expect(source.getCurrent).toHaveBeenCalledTimes(1);

    await expect(getXkcdUsecase({ text: " 42 ", xkcdRepository: source })).resolves.toEqual(comic);
    expect(source.get).toHaveBeenCalledWith(42);

    await expect(
      getXkcdUsecase({ text: "anything else", xkcdRepository: source }),
    ).resolves.toEqual(comic);
    expect(source.getRandom).toHaveBeenCalledTimes(1);
  });

  it("propagates source errors", async () => {
    const source = createSource();
    vi.mocked(source.getRandom).mockRejectedValue(new Error("xkcd unavailable"));

    await expect(getXkcdUsecase({ text: "random", xkcdRepository: source })).rejects.toThrow(
      "xkcd unavailable",
    );
  });
});
