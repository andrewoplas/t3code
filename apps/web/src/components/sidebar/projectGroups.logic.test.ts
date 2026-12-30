import { describe, expect, it } from "vite-plus/test";

import {
  moveProjectToGroup,
  moveProjectToNamedGroup,
  shiftProjectGroup,
  splitByProjectGroup,
} from "./projectGroups.logic";

const personal = { id: "p", name: "Personal", projectKeys: ["finance", "bnk"] };
const symph = { id: "s", name: "Symph", projectKeys: ["mwell"] };
const groups = [personal, symph];

describe("moveProjectToGroup", () => {
  it("keeps a project in one group, and drops a group left empty", () => {
    expect(moveProjectToGroup(groups, "mwell", "p")).toEqual([
      { ...personal, projectKeys: ["finance", "bnk", "mwell"] },
    ]);
  });
  it("takes a project out of its group", () => {
    expect(moveProjectToGroup(groups, "bnk", null)[0]?.projectKeys).toEqual(["finance"]);
  });
});

describe("moveProjectToNamedGroup", () => {
  it("joins a group by name in any case, or makes one", () => {
    expect(moveProjectToNamedGroup(groups, "kapwa", "symph", "new")[1]?.projectKeys).toEqual([
      "mwell",
      "kapwa",
    ]);
    expect(moveProjectToNamedGroup(groups, "kapwa", "Clients", "new")[2]).toEqual({
      id: "new",
      name: "Clients",
      projectKeys: ["kapwa"],
    });
  });
});

describe("shiftProjectGroup", () => {
  it("swaps with the next shown group, past a hidden one", () => {
    const hidden = { id: "h", name: "Hidden", projectKeys: ["x"] };
    const moved = shiftProjectGroup([personal, hidden, symph], ["p", "s"], "s", -1);
    expect(moved.map((group) => group.id)).toEqual(["s", "h", "p"]);
    expect(shiftProjectGroup(groups, ["p", "s"], "p", -1)).toBe(groups);
  });
});

describe("splitByProjectGroup", () => {
  it("lists a grouped project only in its folder, and hides a folder with none here", () => {
    const project = (projectKey: string) => ({ projectKey });
    const split = splitByProjectGroup(
      {
        pinned: [project("mwell"), project("kitchen")],
        others: [project("bnk"), project("loose")],
      },
      [...groups, { id: "w", name: "Windows", projectKeys: ["far"] }],
    );
    expect(split.pinned).toEqual([project("kitchen")]);
    expect(split.others).toEqual([project("loose")]);
    expect(split.folders.map((f) => [f.group.name, f.projects.map((p) => p.projectKey)])).toEqual([
      ["Personal", ["bnk"]],
      ["Symph", ["mwell"]],
    ]);
  });
});
