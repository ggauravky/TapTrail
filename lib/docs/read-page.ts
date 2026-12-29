import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";
import { DocsPage } from "@/components/docs-page";
import { Section } from "@/components/text-page";
import { sectionId } from "@/lib/docs/section-id";
import { topicOf } from "@/lib/docs/topics";
import type { Entry } from "@/lib/docs/search";

/**
 * Reads the words of a guide from the guide itself, so the search can never
 * differ from the page. Guides are plain functions without data of their own.
 */

type Props = Record<string, unknown> & { children?: ReactNode };
const isElement = (node: ReactNode): node is ReactElement<Props> => isValidElement(node);

/** These stand inside a sentence. All others end one. */
const inline = new Set(["a", "abbr", "b", "code", "em", "i", "kbd", "mark", "span", "strong", "time", "wbr"]);

/** What a component draws. Parts that run in the browser cannot be called here, so their content is read instead. */
function drawn({ type, props }: ReactElement<Props>): ReactNode {
  if (typeof type !== "function" || "$$typeof" in type) return props.children;
  try {
    return (type as (props: Props) => ReactNode)(props);
  } catch {
    return props.children;
  }
}

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (!isElement(node)) return "";
  if (node.type === Fragment) return textOf(node.props.children);
  if (typeof node.type === "string") {
    // The head of a table names its columns, which says nothing in a search result.
    if (node.type === "caption" || node.type === "thead") return "";
    const text = textOf(node.props.children);
    if (inline.has(node.type)) return text;
    // Cells, points and short lines have no full stop, but would run together without one.
    const line = /^(?:td|th|li)$/.test(node.type) || typeof node.props.children === "string";
    return ` ${text}${line && /[\p{L}\p{N}”)]\s*$/u.test(text) ? "." : ""} `;
  }
  return textOf(drawn(node));
}
const wordsOf = (node: ReactNode) => textOf(node).replaceAll(/\s+/g, " ").replaceAll(/ ([.,;:?!])/g, "$1").trim();

const flat = (node: ReactNode): ReactNode[] =>
  Children.toArray(node).flatMap((one) => (isElement(one) && one.type === Fragment ? flat(one.props.children) : [one]));

export function readPage(Page: () => ReactElement): Entry {
  let page: ReactNode = Page();
  while (isElement(page) && page.type !== DocsPage) page = drawn(page);
  if (!isElement(page)) throw new Error("This page is not a DocsPage");
  const { page: about, children } = page.props as unknown as Parameters<typeof DocsPage>[0];

  const intro: string[] = [];
  const sections: Entry["sections"] = [];
  for (const part of flat(children)) {
    if (isElement(part) && part.type === Section) {
      const title = String(part.props.title);
      sections.push({ id: sectionId(title), title, text: wordsOf(part.props.children) });
    } else {
      intro.push(wordsOf(part));
    }
  }
  return {
    path: about.path,
    title: about.title,
    topic: topicOf(about)?.name ?? "",
    sections: [{ id: "", title: "", text: intro.filter(Boolean).join(" ") }, ...sections],
  };
}
