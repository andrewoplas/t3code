import type { Element, ElementContent } from "hast";
import { describe, expect, it } from "vite-plus/test";

import { parseNextBlockquote } from "./nextAction.logic";

const text = (value: string): ElementContent => ({ type: "text", value });
const el = (tagName: string, ...children: ElementContent[]): Element => ({
  type: "element",
  tagName,
  properties: {},
  children,
});

describe("parseNextBlockquote", () => {
  it("reads the owner and keywords, marking the recommended one", () => {
    const quote = el(
      "blockquote",
      el("h3", text("💡 Next (you)")),
      el(
        "p",
        text("Reply "),
        el("code", text("approve rule")),
        text(" "),
        el("strong", text("(recommended)")),
        text(" or "),
        el("code", text("cco only")),
        text(". Files live in "),
        el("code", text("~/Documents/vibe-coding/t3code")),
        text("."),
      ),
    );
    expect(parseNextBlockquote(quote)).toEqual({
      owner: "you",
      keywords: [
        { text: "approve rule", recommended: true },
        { text: "cco only", recommended: false },
      ],
    });
  });

  it("reads a Next without owner or keywords", () => {
    expect(
      parseNextBlockquote(el("blockquote", el("h3", text("💡 Next")), el("p", text("Done.")))),
    ).toEqual({ owner: null, keywords: [] });
  });

  it("ignores other quotes", () => {
    expect(parseNextBlockquote(el("blockquote", el("p", text("Next (you) do it"))))).toBeNull();
    expect(parseNextBlockquote(el("blockquote", el("h3", text("Notes"))))).toBeNull();
    expect(parseNextBlockquote(undefined)).toBeNull();
  });
});
