// Fork-only. What the project rail lists, and the badge each project carries.
import type { EnvironmentId } from "@t3tools/contracts";

interface RailGroup {
  readonly projectKey: string;
  readonly pinned: boolean;
  readonly archived: boolean;
  readonly memberProjectRefs: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly projectId: string;
  }>;
}
interface RailThread {
  readonly environmentId: EnvironmentId;
  readonly projectId: string;
}

/** Why a thread wants a look, strongest first; null when it does not. */
export type RailThreadState = "needsYou" | "failed" | "unread" | null;

/** What a project's icon carries: how many threads need you, else a failure, else unread work. */
export type RailBadge =
  | { readonly kind: "needsYou"; readonly count: number }
  | { readonly kind: "failed" }
  | { readonly kind: "unread" };

/** The projects the rail lists: pinned ones first, then the rest, each in the menu's order. */
export function railProjects<T extends RailGroup>(
  groups: ReadonlyArray<T>,
): { readonly pinned: T[]; readonly others: T[] } {
  const open = groups.filter((group) => !group.archived);
  return {
    pinned: open.filter((group) => group.pinned),
    others: open.filter((group) => !group.pinned),
  };
}

/**
 * The projects with a thread on `device`; all of them when no device is picked. A project that
 * is only set up on a device, with no thread there, stays off that device's rail, as the list
 * hides its empty folder.
 */
export function railGroupsOnDevice<T extends RailGroup>(
  groups: ReadonlyArray<T>,
  device: EnvironmentId | null,
  threads: ReadonlyArray<RailThread>,
): ReadonlyArray<T> {
  if (device === null) return groups;
  const used = new Set<string>();
  for (const thread of threads) {
    if (thread.environmentId === device) used.add(thread.projectId);
  }
  return groups.filter((group) =>
    group.memberProjectRefs.some((ref) => ref.environmentId === device && used.has(ref.projectId)),
  );
}

/** Each project's badge, by project key. A project with nothing to show has no entry. */
export function railBadges<T extends RailThread>(
  groups: ReadonlyArray<RailGroup>,
  threads: ReadonlyArray<T>,
  stateOf: (thread: T) => RailThreadState,
): ReadonlyMap<string, RailBadge> {
  const groupOfProject = new Map<string, string>();
  for (const group of groups) {
    for (const ref of group.memberProjectRefs) {
      groupOfProject.set(`${ref.environmentId}:${ref.projectId}`, group.projectKey);
    }
  }
  const tally = new Map<string, { needsYou: number; failed: boolean; unread: boolean }>();
  for (const thread of threads) {
    const key = groupOfProject.get(`${thread.environmentId}:${thread.projectId}`);
    if (key === undefined) continue;
    const state = stateOf(thread);
    if (state === null) continue;
    const entry = tally.get(key) ?? { needsYou: 0, failed: false, unread: false };
    if (state === "needsYou") entry.needsYou += 1;
    else entry[state] = true;
    tally.set(key, entry);
  }
  const badges = new Map<string, RailBadge>();
  for (const [key, entry] of tally) {
    badges.set(
      key,
      entry.needsYou > 0
        ? { kind: "needsYou", count: entry.needsYou }
        : entry.failed
          ? { kind: "failed" }
          : { kind: "unread" },
    );
  }
  return badges;
}

/** One badge for a folder of projects: the counts added up, else a failure, else unread work. */
export function combineBadges(badges: ReadonlyArray<RailBadge | undefined>): RailBadge | undefined {
  let count = 0;
  let failed = false;
  let unread = false;
  for (const badge of badges) {
    if (badge?.kind === "needsYou") count += badge.count;
    else if (badge?.kind === "failed") failed = true;
    else if (badge?.kind === "unread") unread = true;
  }
  if (count > 0) return { kind: "needsYou", count };
  return failed ? { kind: "failed" } : unread ? { kind: "unread" } : undefined;
}

/** A click shows only that project, or all again on the one already shown alone. */
export function railSelection(selected: ReadonlyArray<string>, clicked: string): string[] {
  return selected.length === 1 && selected[0] === clicked ? [] : [clicked];
}
