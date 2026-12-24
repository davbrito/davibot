export const RAE_CACHE_PREFIX = "rae-cache";
export const SESSION_KEY = "session";
export const SESSION_PREFIX = `${SESSION_KEY}:`;
export const XKCD_SUBSCRIPTION_KEY = "xkcd_subscription";
export const XKCD_SUBSCRIPTION_PREFIX = `${XKCD_SUBSCRIPTION_KEY}:`;
export const ADMIN_CHAT_IDS_KEY = "admin_chat_ids";
export const BOT_INFO_KEY = "bot-info";
export const XKCD_LAST_RUN_KEY = "cron:xkcd:last_run";

export function sessionKey(id: string) {
  return `${SESSION_PREFIX}${id}`;
}

export function sessionIdFromKey(key: string) {
  return key.slice(SESSION_PREFIX.length);
}

export function xkcdSubscriptionKey(chatId: number) {
  return `${XKCD_SUBSCRIPTION_PREFIX}${chatId}`;
}

export function parseChatId(raw: string): number | undefined {
  if (!/^-?\d+$/.test(raw)) return undefined;
  const chatId = Number(raw);
  return Number.isSafeInteger(chatId) ? chatId : undefined;
}

export function xkcdSubscriptionChatId(key: string): number | undefined {
  return parseChatId(key.slice(XKCD_SUBSCRIPTION_PREFIX.length));
}
