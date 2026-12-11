import { describe, expect, it } from "vite-plus/test";

import { parsePortfolioGlance, plainText, threadFromUrl } from "./portfolioGlance.logic";

const GLANCE = JSON.stringify({
  need: 3,
  flags: 1,
  prs: 6,
  now: 1796972427,
  alerts: [
    {
      id: "flag:SPEC-298:Merged into stg",
      title: "SPEC-298 is out of sync",
      body: "Merged into stg",
      url: "https://acme.atlassian.net/browse/SPEC-298",
    },
    {
      id: "chat:mcp-launch-6c57",
      title: "SPEC-367 · prod regression",
      body: "Send Gerb the [#370](https://bitbucket.org/o/r/pull-requests/370) `now`",
      url: "t3code://threads/env-1/mcp%3Alaunch%3A6c57",
    },
    {
      id: "ping:gmail:1a25",
      title: "Jade · Kollab",
      body: "RSVP: Sprint 8 Review",
      url: "https://mail.google.com/x",
    },
    { id: "other:1", title: "ignored", body: "", url: "" },
  ],
});

describe("parsePortfolioGlance", () => {
  it("groups people, chats and out-of-sync items and opens chats in place", () => {
    const glance = parsePortfolioGlance(GLANCE);
    expect(glance?.needCount).toBe(3);
    expect(glance?.writtenAt).toBe(1796972427);
    expect(glance?.items.map((item) => [item.kind, item.source, item.title, item.body])).toEqual([
      ["person", "gmail", "Jade · Kollab", "RSVP: Sprint 8 Review"],
      ["chat", null, "SPEC-367 · prod regression", "Send Gerb the #370 now"],
      ["outOfSync", null, "SPEC-298 is out of sync", "Merged into stg"],
    ]);
    expect(glance?.items[1]?.thread).toEqual({
      environmentId: "env-1",
      threadId: "mcp:launch:6c57",
    });
    expect(glance?.items[0]?.thread).toBeNull();
  });

  it("returns null for files it cannot read", () => {
    expect(parsePortfolioGlance("not json")).toBeNull();
    expect(parsePortfolioGlance('{"need": 1}')).toBeNull();
  });
});

describe("helpers", () => {
  it("flattens markdown to one line", () => {
    expect(plainText("Reply `ok all` **(recommended)**,\n[here](https://x.dev)")).toBe(
      "Reply ok all (recommended), here",
    );
  });

  it("reads only t3code thread links", () => {
    expect(threadFromUrl("https://example.com")).toBeNull();
    expect(threadFromUrl(null)).toBeNull();
    expect(threadFromUrl("t3code://threads/e/t")).toEqual({ environmentId: "e", threadId: "t" });
  });
});
