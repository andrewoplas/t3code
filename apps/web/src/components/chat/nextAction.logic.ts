// Fork-only. Reads the "💡 Next (owner)" blockquote agents end replies with: the owner from its
// heading, and reply keywords from the `code` spans in its text.
import type { Element, ElementContent } from "hast";

export interface NextAction {
  readonly owner: string | null;
  readonly keywords: ReadonlyArray<{ readonly text: string; readonly recommended: boolean }>;
}

const HEADING = /^h[1-6]$/;
const NEXT = /^\s*(?:💡\s*)?Next\b\s*(?:\(([^)]+)\))?/u;
// Keywords are short replies; paths, commands and file names in code are not.
const KEYWORD = /^[\p{L}\p{N} '+_-]{1,40}$/u;
const MAX_KEYWORDS = 6;

function textOf(node: ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(textOf).join("");
  return "";
}

function elements(children: ReadonlyArray<ElementContent>): Element[] {
  return children.filter((child): child is Element => child.type === "element");
}

/** The Next action a blockquote holds, or null when it is any other quote. */
export function parseNextBlockquote(node: Element | undefined): NextAction | null {
  if (!node) return null;
  const [heading, ...rest] = elements(node.children);
  if (!heading || !HEADING.test(heading.tagName)) return null;
  const match = NEXT.exec(textOf(heading));
  if (!match) return null;

  const keywords: { text: string; recommended: boolean }[] = [];
  const visit = (children: ReadonlyArray<ElementContent>) => {
    children.forEach((child, index) => {
      if (child.type !== "element") return;
      if (child.tagName !== "code") return visit(child.children);
      const text = textOf(child).trim();
      if (!KEYWORD.test(text) || keywords.some((keyword) => keyword.text === text)) return;
      // "(recommended)" right after the keyword, in bold or plain text, marks it.
      const after = children
        .slice(index + 1, index + 3)
        .map(textOf)
        .join("");
      const recommended = /^\s*\(?recommended\)?/i.test(after);
      if (keywords.length < MAX_KEYWORDS) keywords.push({ text, recommended });
    });
  };
  rest.forEach((element) => visit([element]));
  return { owner: match[1]?.trim() || null, keywords };
}
