import { RAE_BASE_URL } from "$application/services/rae.ts";

import { fetchRae } from "./rae-web.ts";

export async function searchDictionaryEntries(
  query: string,
  offset: number = 0,
  limit: number = 5,
): Promise<string[]> {
  const response = await fetchRae(`${RAE_BASE_URL}/srv/keys?q=${encodeURIComponent(query)}`);
  const keys = (await response.json()) as string[];
  return keys.map((key) => key.split("|")[0] ?? "").slice(offset, offset + limit);
}
