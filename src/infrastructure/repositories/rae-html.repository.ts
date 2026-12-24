import { raeWordUrl } from "$application/services/rae.ts";

import type { RaeCache } from "../kv/rae-cache.ts";
import { fetchRae } from "./rae-web.ts";

export class RaeRepository {
  constructor(private readonly cache: RaeCache) {}

  async #getFromCache(word: string) {
    try {
      return await this.cache.get(word);
    } catch (error) {
      console.error("Failed to get cached word", {
        word,
        error: error instanceof Error ? error.message : String(error),
      });
      return undefined;
    }
  }

  async #setCache(word: string, html: string) {
    try {
      await this.cache.set(word, html);
    } catch (error) {
      console.error("Failed to cache word", {
        word,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async getWordHtml(word: string) {
    const url = raeWordUrl(word);
    const cached = await this.#getFromCache(word);
    console.log(`[dict] Cache ${cached ? "hit" : "miss"} for word: ${word}`);
    if (cached) return { url, html: cached };

    const response = await fetchRae(url);
    const html = await response.text();
    await this.#setCache(word, html);

    return { url, html };
  }
}
