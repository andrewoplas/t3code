import { describe, expect, it } from "vite-plus/test";

import {
  parsePortfolioDashboard,
  plainText,
  pullRequestLabel,
  shortAge,
  threadFromUrl,
} from "./portfolioGlance.logic";

const DASHBOARD = JSON.stringify({
  now: 1000000,
  pings: [
    {
      id: "gmail:1",
      source: "email",
      from: "Jade",
      chat: "Kollab",
      ask: "RSVP: Sprint 8 Review",
      url: "https://mail.google.com/x",
      received: 990000,
    },
  ],
  need: [
    {
      id: "c1",
      project: "mwell",
      name: "mWell",
      title: "SPEC-367 · prod regression",
      next: "Send Gerb the [#370](https://bitbucket.org/o/r/pull-requests/370) `now`",
      url: "t3code://threads/env-1/mcp%3Alaunch%3A6c57",
      updated: "999400",
    },
    { id: "c2", project: "x", name: "X", title: "", next: "", url: null, updated: null },
  ],
  working: [],
  flags: [
    { key: "SPEC-298", url: "https://j/browse/SPEC-298", msg: "Merged into stg", move: "QA" },
  ],
  prs: [
    {
      id: 370,
      repo: "health-id",
      title: "[Fix][Drew] SPEC-367 Revert the hotfix",
      url: "https://b/370",
      status: "QA",
    },
  ],
});

describe("parsePortfolioDashboard", () => {
  it("reads every list and tidies the text", () => {
    const board = parsePortfolioDashboard(DASHBOARD);
    expect(board?.writtenAt).toBe(1000000);
    expect(board?.pings[0]).toMatchObject({ from: "Jade", ask: "RSVP: Sprint 8 Review" });
    expect(board?.need).toEqual([
      {
        id: "c1",
        project: "mwell",
        projectName: "mWell",
        title: "SPEC-367 · prod regression",
        next: "Send Gerb the #370 now",
        url: "t3code://threads/env-1/mcp%3Alaunch%3A6c57",
        updated: 999400,
      },
    ]);
    expect(board?.flags[0]).toEqual({
      key: "SPEC-298",
      url: "https://j/browse/SPEC-298",
      message: "Merged into stg",
      move: "QA",
    });
    expect(board?.pullRequests[0]).toMatchObject({
      id: 370,
      title: "SPEC-367 Revert the hotfix",
      status: "QA",
    });
  });

  it("returns null for files it cannot read", () => {
    expect(parsePortfolioDashboard("not json")).toBeNull();
    expect(parsePortfolioDashboard('{"now": 1}')).toBeNull();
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
    expect(threadFromUrl("t3code://threads/e/mcp%3Aa")).toEqual({
      environmentId: "e",
      threadId: "mcp:a",
    });
  });

  it("shortens ages", () => {
    expect(shortAge(10000, 10000 - 17 * 60)).toBe("17m");
    expect(shortAge(100000, 100000 - 11 * 3600)).toBe("11h");
    expect(shortAge(1000000, 1000000 - 2 * 86400)).toBe("2d");
    expect(shortAge(1000, null)).toBe("");
  });

  it("drops the bracketed prefix from pull request titles", () => {
    expect(pullRequestLabel("[Fix][Drew] SPEC-1 Do it")).toBe("SPEC-1 Do it");
    expect(pullRequestLabel("Plain title")).toBe("Plain title");
  });
});
