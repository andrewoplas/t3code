import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import {
  deviceProjectKeys,
  devicesWaiting,
  deviceTabNames,
  rowDeviceLabel,
} from "./sidebarDevice.logic";

const mac = EnvironmentId.make("mac");
const windows = EnvironmentId.make("windows");
const projects = [
  { environmentId: mac, id: "kitchen" },
  { environmentId: windows, id: "kitchen" },
];
const threads = [{ environmentId: windows, projectId: ProjectId.make("gone") }];

describe("rowDeviceLabel", () => {
  const labels = new Map([
    [mac, "Mac"],
    [windows, "Windows"],
  ]);
  const macOnly = new Map([[mac, "Mac"]]);

  it("names each device while two are connected", () => {
    expect(rowDeviceLabel(labels, labels, mac)).toBe("Mac");
  });
  it("names only the disconnected device's threads when one is connected", () => {
    expect(rowDeviceLabel(labels, macOnly, mac)).toBeNull();
    expect(rowDeviceLabel(labels, macOnly, windows)).toBe("Windows");
  });
});

describe("deviceTabNames", () => {
  const names = (...labels: [string, string]) => [
    ...deviceTabNames(
      new Map([
        [mac, labels[0]],
        [windows, labels[1]],
      ]),
    ).values(),
  ];

  it("drops the owner and the model", () => {
    expect(names("Andrew’s MacBook Pro", "Windows Desktop")).toEqual(["MacBook", "Windows"]);
  });

  it("keeps enough to tell devices apart", () => {
    expect(names("Andrew's MacBook Pro", "Andrew's MacBook Air")).toEqual([
      "MacBook Pro",
      "MacBook Air",
    ]);
    expect(names("Ana's MacBook Pro", "Ben's MacBook Pro")).toEqual([
      "Ana's MacBook Pro",
      "Ben's MacBook Pro",
    ]);
  });
});

describe("deviceProjectKeys", () => {
  it("keeps the chosen projects when no device is picked", () => {
    const chosen = new Set(["mac:kitchen"]);
    expect(deviceProjectKeys({ device: null, chosen, projects, threads })).toBe(chosen);
    expect(deviceProjectKeys({ device: null, chosen: null, projects, threads })).toBeNull();
  });

  it("keeps one device's projects, with those only a thread still names", () => {
    expect(deviceProjectKeys({ device: windows, chosen: null, projects, threads })).toEqual(
      new Set(["windows:kitchen", "windows:gone"]),
    );
  });

  it("combines a project filter with the device", () => {
    const chosen = new Set(["mac:kitchen", "windows:kitchen"]);
    expect(deviceProjectKeys({ device: mac, chosen, projects, threads })).toEqual(
      new Set(["mac:kitchen"]),
    );
  });
});

describe("devicesWaiting", () => {
  it("names devices with a pending approval or question, ignoring archived threads", () => {
    const thread = { hasPendingApprovals: false, hasPendingUserInput: false, archivedAt: null };
    expect(
      devicesWaiting([
        { ...thread, environmentId: mac },
        { ...thread, environmentId: windows, hasPendingUserInput: true },
        { ...thread, environmentId: mac, hasPendingApprovals: true, archivedAt: "x" },
      ]),
    ).toEqual(new Set([windows]));
  });
});
