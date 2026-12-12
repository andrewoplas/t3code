import { describe, expect, it } from "vite-plus/test";

import {
  hostPanelPage,
  parsePanelStore,
  parsePortfolioGlance,
  parsePortfolioTheme,
  requestFromUrl,
  threadFromUrl,
} from "./portfolioGlance.logic";

describe("Portfolio files", () => {
  it("reads the count, time and inbox", () => {
    expect(parsePortfolioGlance('{"need":7,"now":100,"inbox":"/repo"}')).toEqual({
      need: 7,
      writtenAt: 100,
      inbox: "/repo",
    });
    expect(parsePortfolioGlance('{"need":7,"now":100}')?.inbox).toBeNull();
    expect(parsePortfolioGlance("not json")).toBeNull();
    expect(parsePortfolioGlance('{"now":1}')).toBeNull();
  });

  it("falls back to the default theme and an empty store", () => {
    expect(parsePortfolioTheme('{"theme":"xmas"}')).toBe("xmas");
    expect(parsePortfolioTheme(null)).toBe("default");
    expect(parsePanelStore('{"a":"1","b":2}')).toEqual({ a: "1" });
    expect(parsePanelStore("oops")).toEqual({});
  });
});

describe("hostPanelPage", () => {
  it("puts the settings first without letting a value close the script", () => {
    const page = hostPanelPage("<html><head><title>x</title></head></html>", {
      dark: true,
      store: { k: "</script><b>" },
    });
    expect(page).toContain("<head><script>window.PORTFOLIO_HOST=");
    expect(page).toContain("\\u003c/script>\\u003cb>");
    expect(page.match(/<\/script>/g)).toHaveLength(1);
  });
});

describe("panel links", () => {
  it("turns panel actions into requests and refuses anything else", () => {
    expect(
      requestFromUrl("portfolio://move?key=SPEC-1&project=mwell&target=Code%20Review"),
    ).toEqual({ action: "move", key: "SPEC-1", project: "mwell", target: "Code Review" });
    expect(requestFromUrl("portfolio://dismiss?chat=ping%3A1")).toEqual({
      action: "dismiss",
      id: "ping:1",
    });
    expect(requestFromUrl("portfolio://refresh")).toEqual({ action: "refresh" });
    expect(requestFromUrl("portfolio://stop")).toBeNull();
    expect(requestFromUrl("portfolio://constructor")).toBeNull();
    expect(requestFromUrl("https://example.com")).toBeNull();
  });

  it("reads only t3code thread links", () => {
    expect(threadFromUrl("https://example.com")).toBeNull();
    expect(threadFromUrl("t3code://threads/e/mcp%3Aa")).toEqual({
      environmentId: "e",
      threadId: "mcp:a",
    });
  });
});
