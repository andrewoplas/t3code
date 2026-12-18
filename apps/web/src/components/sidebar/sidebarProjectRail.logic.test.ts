import { EnvironmentId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { projectsWaiting, railProjects, railSelection } from "./sidebarProjectRail.logic";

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

describe("railProjects", () => {
  it("lists pinned projects that are not archived", () => {
    expect(railProjects([...groups, group("loose", false)]).map((g) => g.projectKey)).toEqual([
      "kitchen",
      "mwell",
    ]);
  });
});

describe("projectsWaiting", () => {
  it("marks a project when a thread on any of its devices waits", () => {
    const thread = { hasPendingApprovals: false, hasPendingUserInput: false, archivedAt: null };
    expect(
      projectsWaiting(groups, [
        { ...thread, environmentId: win, projectId: "mwell", hasPendingUserInput: true },
        { ...thread, environmentId: mac, projectId: "kitchen" },
        {
          ...thread,
          environmentId: mac,
          projectId: "old",
          hasPendingApprovals: true,
          archivedAt: "x",
        },
      ]),
    ).toEqual(new Set(["mwell"]));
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
