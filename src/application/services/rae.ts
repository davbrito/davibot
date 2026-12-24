export const RAE_HOST = "dle.rae.es";
export const RAE_BASE_URL = `https://${RAE_HOST}`;

export function raeWordUrl(word: string) {
  return `${RAE_BASE_URL}/${encodeURI(word)}`;
}
