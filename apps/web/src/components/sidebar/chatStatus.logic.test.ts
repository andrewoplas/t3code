import { presentThreadShell } from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadFixture } from "../../test-fixtures";
import {
  keepUnchangedRecords,
  mostUrgentStatus,
  parseChatStatusFile,
  resolveChatStatus,
  type ChatStatusRecord,
} from "./chatStatus.logic";

const record = (status: ChatStatusRecord["status"], owner: string | null = null) => ({
  status,
  owner,
  next: null,
});

describe("parseChatStatusFile", () => {
  it("reads known statuses and skips the rest", () => {
    const records = parseChatStatusFile(
      JSON.stringify({
        now: 1,
        threads: {
          a: { status: "waiting", owner: "Nik", next: " Check it ", at: 1 },
          b: { status: "unknown" },
          c: null,
        },
      }),
    );
    expect([...records!]).toEqual([["a", { status: "waiting", owner: "Nik", next: "Check it" }]]);
  });
  it("gives null for a file that is not one", () => {
    expect(parseChatStatusFile("{")).toBeNull();
    expect(parseChatStatusFile("null")).toBeNull();
  });
});

describe("keepUnchangedRecords", () => {
  it("keeps the old records when nothing changed, and only the changed one is new", () => {
    const before = new Map([
      ["a", record("done")],
      ["b", record("working")],
    ]);
    const same = new Map([
      ["a", record("done")],
      ["b", record("working")],
    ]);
    expect(keepUnchangedRecords(before, same)).toBe(before);
    const after = keepUnchangedRecords(before, new Map([...same, ["b", record("done")]]));
    expect(after.get("a")).toBe(before.get("a"));
    expect(after.get("b")?.status).toBe("done");
  });
});

describe("resolveChatStatus", () => {
  it("shows a circle only as a color, never in the title", () => {
    const { environmentId, source } = makeThreadFixture({ title: "🔴 Review prompts" });
    const thread = presentThreadShell(environmentId, {
      ...source,
      group: { id: "g", name: "🟢 Prompts" },
    });
    expect(thread.title).toBe("Review prompts");
    expect(thread.group?.name).toBe("Prompts");
    expect(resolveChatStatus(thread, undefined)).toBe("needsYou");
  });
  it("trusts the record over an old circle", () => {
    const thread = makeThreadFixture({ title: "🔴 KMD migration" });
    expect(resolveChatStatus(thread, record("waiting", "Nik"))).toBe("waiting");
    expect(resolveChatStatus(thread, record("paused"))).toBeNull();
  });
  it("shows nothing without a record or circle, or on an archived thread", () => {
    expect(resolveChatStatus(makeThreadFixture({ title: "Plain" }), undefined)).toBeNull();
    const archived = makeThreadFixture({ archivedAt: "2026-01-01T00:00:00.000Z" });
    expect(resolveChatStatus(archived, record("blocked"))).toBeNull();
  });
});

describe("mostUrgentStatus", () => {
  it("puts needs you first", () => {
    expect(mostUrgentStatus(["done", null, "needsYou", "working"])).toBe("needsYou");
    expect(mostUrgentStatus([null])).toBeNull();
  });
});
