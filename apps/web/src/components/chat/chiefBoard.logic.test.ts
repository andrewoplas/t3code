import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import { chiefBoardRows, isSettledThread, ledGroupId } from "./chiefBoard.logic";

const GROUP = { id: "g1", name: "🐞 Chief Bug Officer" };

function shell(overrides: Record<string, unknown>): EnvironmentThreadShell {
  return {
    id: "t",
    environmentId: "e",
    title: "Thread",
    group: GROUP,
    archivedAt: null,
    settledAt: null,
    settledOverride: null,
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    updatedAt: "2026-12-10T00:00:00.000Z",
    ...overrides,
  } as unknown as EnvironmentThreadShell;
}

const lead = shell({ id: "lead", title: "🐞 Chief Bug Officer" });

describe("ledGroupId", () => {
  it("names the group a thread shares its title with", () => {
    expect(ledGroupId(lead)).toBe("g1");
    expect(ledGroupId(shell({ title: "🟢 SPEC-1 · fix" }))).toBeNull();
    expect(ledGroupId(shell({ title: "No group", group: null }))).toBeNull();
  });
});

describe("isSettledThread", () => {
  it("follows the override before the settled time", () => {
    expect(isSettledThread({ settledOverride: null, settledAt: "x" })).toBe(true);
    expect(isSettledThread({ settledOverride: "active", settledAt: "x" })).toBe(false);
    expect(isSettledThread({ settledOverride: "settled", settledAt: null })).toBe(true);
    expect(isSettledThread({ settledOverride: null, settledAt: null })).toBe(false);
  });
});

describe("chiefBoardRows", () => {
  it("lists the group's other threads, needing you first, then working, then newest", () => {
    const threads = [
      lead,
      shell({
        id: "a",
        title: "🟢 SPEC-1 · done",
        settledAt: "x",
        updatedAt: "2026-12-10T05:00:00Z",
      }),
      shell({ id: "b", title: "🟡 SPEC-2 · building", updatedAt: "2026-12-10T01:00:00Z" }),
      shell({ id: "c", title: "🔴 SPEC-3 · blocked", updatedAt: "2026-12-09T00:00:00Z" }),
      shell({ id: "d", title: "SPEC-4 · open", updatedAt: "2026-12-10T03:00:00Z" }),
      shell({ id: "e", title: "Other group", group: { id: "g2", name: "x" } }),
      shell({ id: "f", title: "Archived", archivedAt: "x" }),
    ];
    const rows = chiefBoardRows(threads, lead, "g1", (thread) => thread.id === "b");
    expect(rows.map((row) => [row.thread.id, row.state, row.circle, row.label])).toEqual([
      ["c", "needsYou", "🔴", "SPEC-3 · blocked"],
      ["b", "working", "🟡", "SPEC-2 · building"],
      ["d", "open", null, "SPEC-4 · open"],
      ["a", "settled", "🟢", "SPEC-1 · done"],
    ]);
  });

  it("puts a thread waiting on approval in needs you", () => {
    const rows = chiefBoardRows(
      [shell({ id: "a", title: "🟡 SPEC-1", hasPendingApprovals: true })],
      lead,
      "g1",
      () => true,
    );
    expect(rows[0]?.state).toBe("needsYou");
  });
});
