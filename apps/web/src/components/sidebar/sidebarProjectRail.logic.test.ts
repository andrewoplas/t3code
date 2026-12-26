import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import {
  combineBadges,
  railBadges,
  railDevices,
  railGroupsOnDevices,
  railProjects,
  railSelection,
  type RailThreadState,
} from "./sidebarProjectRail.logic";

const mac = EnvironmentId.make("mac");
const win = EnvironmentId.make("win");
const group = (projectKey: string, pinned: boolean, archived = false) => ({
  projectKey,
  pinned,
  archived,
  memberProjectRefs: [
    { environmentId: mac, projectId: projectKey },
    { environmentId: win, projectId: projectKey },
  ],
});
const groups = [group("kitchen", true), group("mwell", true), group("old", true, true)];

describe("railDevices", () => {
  it("covers the picked device, else the connected ones", () => {
    expect(railDevices(win, new Set([mac, win]))).toEqual(new Set([win]));
    expect(railDevices(null, new Set([mac]))).toEqual(new Set([mac]));
  });
  it("covers every device before any has connected", () => {
    expect(railDevices(null, new Set())).toBeNull();
  });
});

describe("railGroupsOnDevices", () => {
  const macOnly = {
    ...group("mac-only", false),
    memberProjectRefs: [{ environmentId: mac, projectId: "mac-only" }],
  };
  const all = [...groups, macOnly];
  const threads = [
    { environmentId: mac, projectId: "kitchen" },
    { environmentId: win, projectId: "mwell" },
    { environmentId: mac, projectId: "mwell" },
  ];
  it("drops a project whose threads all sit on another device", () => {
    expect(railGroupsOnDevices(all, new Set([win]), threads).map((g) => g.projectKey)).toEqual([
      "mwell",
      "old",
    ]);
  });
  it("keeps a project set up on the device that has no loaded thread anywhere", () => {
    expect(railGroupsOnDevices(all, new Set([mac]), threads).map((g) => g.projectKey)).toEqual([
      "kitchen",
      "mwell",
      "old",
      "mac-only",
    ]);
  });
  it("drops a project set up only on a disconnected device, even with no thread", () => {
    expect(railGroupsOnDevices([macOnly], new Set([win]), [])).toEqual([]);
  });
  it("keeps every project across all devices", () => {
    expect(railGroupsOnDevices(all, new Set([mac, win]), threads)).toHaveLength(4);
    expect(railGroupsOnDevices(all, null, threads)).toHaveLength(4);
  });
});

describe("railProjects", () => {
  it("lists pinned projects, then the others, without archived ones", () => {
    const { pinned, others } = railProjects([group("loose", false), ...groups]);
    expect(pinned.map((g) => g.projectKey)).toEqual(["kitchen", "mwell"]);
    expect(others.map((g) => g.projectKey)).toEqual(["loose"]);
  });
});

describe("railBadges", () => {
  const thread = (environmentId: EnvironmentId, projectId: string, state: RailThreadState) => ({
    environmentId,
    projectId,
    state,
  });

  it("counts threads that need you across a project's devices", () => {
    const badges = railBadges(
      groups,
      [
        thread(win, "mwell", "needsYou"),
        thread(mac, "mwell", "needsYou"),
        thread(mac, "mwell", "failed"),
        thread(mac, "kitchen", null),
        thread(mac, "unknown", "needsYou"),
      ],
      (t) => t.state,
    );
    expect([...badges]).toEqual([["mwell", { kind: "needsYou", count: 2 }]]);
  });

  it("shows a failure before unread work", () => {
    const badges = railBadges(
      groups,
      [
        thread(mac, "mwell", "unread"),
        thread(mac, "mwell", "failed"),
        thread(mac, "kitchen", "unread"),
      ],
      (t) => t.state,
    );
    expect(badges.get("mwell")).toEqual({ kind: "failed" });
    expect(badges.get("kitchen")).toEqual({ kind: "unread" });
  });
});

describe("railSelection", () => {
  it("picks one project, and clears when it is clicked again", () => {
    expect(railSelection([], "mwell")).toEqual(["mwell"]);
    expect(railSelection(["kitchen"], "mwell")).toEqual(["mwell"]);
    expect(railSelection(["mwell"], "mwell")).toEqual([]);
    expect(railSelection(["mwell", "kitchen"], "mwell")).toEqual(["mwell"]);
  });
});

describe("combineBadges", () => {
  it("adds up counts, and falls back to a failure, then unread work", () => {
    expect(
      combineBadges([
        { kind: "needsYou", count: 2 },
        { kind: "failed" },
        { kind: "needsYou", count: 4 },
      ]),
    ).toEqual({ kind: "needsYou", count: 6 });
    expect(combineBadges([{ kind: "unread" }, undefined, { kind: "failed" }])).toEqual({
      kind: "failed",
    });
    expect(combineBadges([{ kind: "unread" }, undefined])).toEqual({ kind: "unread" });
    expect(combineBadges([undefined])).toBeUndefined();
  });
});
