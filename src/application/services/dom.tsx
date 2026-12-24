import type { CheerioAPI } from "cheerio";
import type { AnyNode, Element } from "domhandler";
import { Fragment } from "react";
import type { ReactNode } from "react";

export interface ReformatNodeOptions {
  expandAbbreviations?: boolean;
  italicSelectors?: string[];
  boldSelectors?: string[];
  underlineSelectors?: string[];
}

export function reformatNode(
  node: AnyNode,
  ops: ReformatNodeOptions = {},
  $: CheerioAPI,
): ReactNode {
  const { expandAbbreviations = true, italicSelectors, boldSelectors, underlineSelectors } = ops;

  if (node.type === "comment") return null;

  if (node.type === "text") {
    return node.data;
  }

  if (node.type !== "tag" && node.type !== "script" && node.type !== "style") {
    return null;
  }
  const element = node as Element;
  const nodeName = element.name.toUpperCase();

  if (["B", "I", "EM", "STRONG", "U", "A"].includes(nodeName)) {
    const TagName = nodeName.toLowerCase() as "b" | "i" | "em" | "strong" | "u" | "a";

    const props: Record<string, any> = {};
    if (TagName === "a") {
      props.href = element.attribs.href;
    }

    return <TagName {...props}>{reformatNodeList(element.children, ops, $)}</TagName>;
  }

  const isItalic = italicSelectors?.some((selector) => $(element).is(selector));
  const isBold = boldSelectors?.some((selector) => $(element).is(selector));
  const isUnderline = underlineSelectors?.some((selector) => $(element).is(selector));

  const result: ReactNode = (() => {
    if (nodeName === "ABBR" && expandAbbreviations && element.attribs.title) {
      return element.attribs.title;
    }
    return reformatNodeList(element.children, ops, $);
  })();

  const tags = [
    ["i", isItalic],
    ["b", isBold],
    ["u", isUnderline],
  ] as const;

  return tags.reduce<ReactNode>((acc, [Tag, use]): ReactNode => {
    if (use) return <Tag>{acc}</Tag>;
    return acc;
  }, result);
}

export function reformatNodeList(
  nodes: Iterable<AnyNode> | null | undefined,
  ops: ReformatNodeOptions = {},
  $: CheerioAPI,
): ReactNode {
  if (!nodes) return null;

  return Array.from(nodes, (node, index) => (
    <Fragment key={index}>{reformatNode(node, ops, $)}</Fragment>
  ));
}
