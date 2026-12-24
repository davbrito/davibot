import { RAE_HOST } from "$application/services/rae.ts";

import { UpstreamUnavailableError } from "../../errors.ts";

export const RAE_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36";

/**
 * `dle.rae.es` sits behind a Cloudflare Managed Challenge that advertises the
 * client hints it expects (`Accept-CH: Sec-CH-UA*`) and answers bare requests
 * with `403 Forbidden` (`cf-mitigated: challenge`). Sending browser-like
 * headers makes the request look like a real visitor instead of a bot.
 */
export const BROWSER_HEADERS: HeadersInit = {
  "User-Agent": RAE_USER_AGENT,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "es-ES,es;q=0.9",
  "Sec-CH-UA": '"Not A;Brand";v="99", "Chromium";v="91", "Google Chrome";v="91"',
  "Sec-CH-UA-Mobile": "?0",
  "Sec-CH-UA-Platform": '"Windows"',
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function fetchRae(url: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { headers: BROWSER_HEADERS });
  } catch (cause) {
    console.error("Could not reach the RAE", { url, error: errorMessage(cause) });
    throw new UpstreamUnavailableError(RAE_HOST, { cause });
  }

  if (!response.ok) {
    const challenge = response.headers.get("cf-mitigated") === "challenge";
    console.error("The RAE refused to serve the request", {
      url,
      status: response.status,
      statusText: response.statusText,
      challenge,
    });
    throw new UpstreamUnavailableError(RAE_HOST, {
      status: response.status,
      statusText: response.statusText,
      challenge,
    });
  }

  return response;
}
