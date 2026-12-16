import { describe, expect, it } from "vite-plus/test";

import { latestThreadSummary, originalAsk, parseThreadSummary } from "./threadSummary.logic";

const BLOCK = `Done with the fix.

<!-- t3-summary
summary: Fixing OTP retry after timeout
status: in progress
next: me | Run QA on staging
steps:
- done: Audited ticket
- doing: Running tests
- todo: Open the PR
-->

> ### Next (me)
> Run QA`;

describe("parseThreadSummary", () => {
  it("reads every field", () => {
    expect(parseThreadSummary(BLOCK)).toEqual({
      about: null,
      summary: "Fixing OTP retry after timeout",
      status: "working",
      next: { owner: "me", action: "Run QA on staging" },
      steps: [
        { state: "done", text: "Audited ticket" },
        { state: "doing", text: "Running tests" },
        { state: "todo", text: "Open the PR" },
      ],
      facts: [],
    });
  });

  it("returns null without a block or with an empty one", () => {
    expect(parseThreadSummary("plain reply")).toBeNull();
    expect(parseThreadSummary("<!-- t3-summary\n-->")).toBeNull();
    expect(parseThreadSummary("<!-- something else -->")).toBeNull();
  });

  it("uses the last block in a message", () => {
    const text = "<!-- t3-summary\nsummary: old\n-->\n\n<!-- t3-summary\nsummary: new\n-->";
    expect(parseThreadSummary(text)?.summary).toBe("new");
  });

  it("ignores example blocks inside code", () => {
    const example = "```\n<!-- t3-summary\nsummary: example\n-->\n```";
    expect(parseThreadSummary(`<!-- t3-summary\nsummary: real\n-->\n\n${example}`)?.summary).toBe(
      "real",
    );
    expect(parseThreadSummary(example)).toBeNull();
    expect(parseThreadSummary("Write `<!-- t3-summary summary: x -->` at the end.")).toBeNull();
    expect(parseThreadSummary("~~~md\n<!-- t3-summary\nsummary: open fence\n-->")).toBeNull();
  });

  it("keeps backticked text in the real block's values", () => {
    const summary = parseThreadSummary(
      "<!-- t3-summary\nsummary: Fixed `otp.ts` retry\nnext: me | Run `pnpm test`\nsteps:\n- done: Patched `a.ts`\n-->",
    );
    expect(summary?.summary).toBe("Fixed `otp.ts` retry");
    expect(summary?.next).toEqual({ owner: "me", action: "Run `pnpm test`" });
    expect(summary?.steps).toEqual([{ state: "done", text: "Patched `a.ts`" }]);
  });

  it("treats an unmarked step as done and a next without owner as unowned", () => {
    const summary = parseThreadSummary("<!-- t3-summary\nnext: Ship it\nsteps:\n- Branched\n-->");
    expect(summary?.next).toEqual({ owner: null, action: "Ship it" });
    expect(summary?.steps).toEqual([{ state: "done", text: "Branched" }]);
  });

  it("drops unknown statuses and keeps an unknown step prefix as text", () => {
    const summary = parseThreadSummary(
      "<!-- t3-summary\nstatus: vibing\nsteps:\n- Patched: otp.ts\n- done: Real\n-->",
    );
    expect(summary?.status).toBeNull();
    expect(summary?.steps).toEqual([
      { state: "done", text: "Patched: otp.ts" },
      { state: "done", text: "Real" },
    ]);
  });

  it("reads facts after a facts heading and steps after a steps heading", () => {
    const summary = parseThreadSummary(
      "<!-- t3-summary\nfacts:\n- Last sync: 12:10, clean\n- Failure streak: 0\nsteps:\n- done: Synced\n-->",
    );
    expect(summary?.facts).toEqual([
      { label: "Last sync", value: "12:10, clean" },
      { label: "Failure streak", value: "0" },
    ]);
    expect(summary?.steps).toEqual([{ state: "done", text: "Synced" }]);
  });

  it("reads an about that wraps and holds a colon", () => {
    const summary = parseThreadSummary(
      "<!-- t3-summary\nabout: A HealthPal dev asked for an endpoint.\nWhy: staff pick the wrong type.\nsummary: PR open\nstatus: done\n-->",
    );
    expect(summary?.about).toBe(
      "A HealthPal dev asked for an endpoint. Why: staff pick the wrong type.",
    );
    expect(summary?.summary).toBe("PR open");
    expect(summary?.status).toBe("done");
  });

  it("caps the step list", () => {
    const steps = Array.from({ length: 30 }, (_, i) => `- done: Step ${i}`).join("\n");
    expect(parseThreadSummary(`<!-- t3-summary\n${steps}\n-->`)?.steps).toHaveLength(20);
  });
});

describe("latestThreadSummary", () => {
  const message = (text: string, status = "completed") => ({
    item: { type: "assistant_message", status, text },
  });

  it("skips streaming replies and messages without a block", () => {
    const items = [
      message("<!-- t3-summary\nsummary: first\n-->"),
      message("interim text before a tool call"),
      { item: { type: "tool_call", status: "completed" } },
      message("<!-- t3-summary\nsummary: streaming\n-->", "running"),
    ];
    expect(latestThreadSummary(items)?.summary).toBe("first");
  });

  it("returns null when no message has a summary", () => {
    expect(latestThreadSummary([message("hello")])).toBeNull();
  });
});

describe("originalAsk", () => {
  it("keeps the request and drops quotes, chips and attached context", () => {
    expect(
      originalAsk(
        'some one ask, please check:\n\n> hi @Drew do you have an `endpoint`?\n> thanks!\n[Thread: Old one; ref=x] [Image: a.png; ref=y]\n<t3_context version="1">\nnoise\n</t3_context>',
      ),
    ).toBe("some one ask, please check: hi @Drew do you have an endpoint? thanks! Old one");
  });

  it("returns null when only attachments were sent", () => {
    expect(originalAsk("[Image: a.png; ref=y]")).toBeNull();
  });
});
