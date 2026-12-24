export const TELEGRAM_MESSAGE_LIMIT = 4096;
export const TELEGRAM_SAFE_TEXT_LIMIT = 4000;

const HTML_TOKEN_PATTERN = /<[^>]*>|&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);|[\s\S]/gu;
const TAG_PATTERN = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*>$/;

/**
 * Truncates rendered Telegram HTML without breaking tags or entities.
 * Returns a string no longer than `maxLength`, closing any open tags.
 */
export function truncateTelegramHtml(html: string, maxLength: number): string {
  if (html.length <= maxLength) return html;
  if (maxLength <= 0) return "";

  const ellipsis = "…";
  const tokens = html.match(HTML_TOKEN_PATTERN) ?? [];
  const openTags: string[] = [];
  let result = "";

  const closingLength = () => openTags.reduce((total, tagName) => total + tagName.length + 3, 0);

  for (const token of tokens) {
    if (token.startsWith("<")) {
      const tagMatch = TAG_PATTERN.exec(token);
      if (!tagMatch) continue;

      const [, isClosing, tagName = ""] = tagMatch;

      if (isClosing) {
        const index = openTags.lastIndexOf(tagName);
        if (index === -1) continue;

        openTags.splice(index, 1);
        if (result.length + token.length + ellipsis.length + closingLength() > maxLength) {
          break;
        }
        result += token;
        continue;
      }

      if (token.endsWith("/>")) {
        if (result.length + token.length + ellipsis.length + closingLength() > maxLength) {
          break;
        }
        result += token;
        continue;
      }

      const nextClosingLength = closingLength() + tagName.length + 3;
      if (result.length + token.length + ellipsis.length + nextClosingLength > maxLength) {
        break;
      }

      result += token;
      openTags.push(tagName);
      continue;
    }

    if (result.length + token.length + ellipsis.length + closingLength() > maxLength) {
      break;
    }
    result += token;
  }

  return `${result}${ellipsis}${openTags
    .toReversed()
    .map((tagName) => `</${tagName}>`)
    .join("")}`;
}
