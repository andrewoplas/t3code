import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadFixture } from "../../test-fixtures";
import { isThreadWatched, setThreadWatched, watchedThreads } from "./watchedThreads.logic";

const mac = EnvironmentId.make("mac");
const win = EnvironmentId.make("win");
const thread = (id: string, environmentId = mac, extra = {}) =>
  makeThreadFixture({ id: ThreadId.make(id), environmentId, ...extra });

describe("setThreadWatched", () => {
  it("remembers a thread until it is unwatched, per machine", () => {
    const ref = scopeThreadRef(mac, ThreadId.make("a"));
    setThreadWatched(ref, true);
    setThreadWatched(ref, true);
    expect(isThreadWatched(ref)).toBe(true);
    expect(isThreadWatched(scopeThreadRef(win, ThreadId.make("a")))).toBe(false);
    setThreadWatched(ref, false);
    expect(isThreadWatched(ref)).toBe(false);
  });
});

describe("watchedThreads", () => {
  it("keeps watched threads from any machine, without archived ones", () => {
    const all = [
      thread("a"),
      thread("a", win),
      thread("b", win),
      thread("c", mac, { archivedAt: "2026-01-01T00:00:00.000Z" }),
    ];
    const found = watchedThreads(all, ["mac:a", "win:b", "mac:c"]);
    expect(found.map((t) => `${t.environmentId}:${t.id}`)).toEqual(["mac:a", "win:b"]);
  });
});
