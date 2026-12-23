import { BROWSER_HEADERS } from "./rae-html.repository.ts";

export async function searchDictionaryEntries(
  query: string,
  offset: number = 0,
  limit: number = 5,
): Promise<string[]> {
  return await fetch(`https://dle.rae.es/srv/keys?q=${encodeURIComponent(query)}`, {
    headers: BROWSER_HEADERS,
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`RAE dictionary search failed with status ${response.status}`);
      }
      return (await response.json()) as string[];
    })
    .catch((error) => {
      console.error("Failed to search RAE dictionary entries", { query, error });
      return [];
    })
    .then((keys) => keys.map((key) => key.split("|")[0] ?? "").slice(offset, offset + limit));
}
