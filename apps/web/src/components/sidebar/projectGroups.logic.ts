// Fork-only. Drew's own groups of projects on the rail, such as Personal and Symph, kept in this
// browser. A project is in one group at most, and a group goes away with its last project.
import * as Schema from "effect/Schema";

export const PROJECT_GROUPS_KEY = "t3code:fork:project-groups";
export const PROJECT_GROUP_NAME_LENGTH = 24;

export const ProjectGroups = Schema.Array(
  Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    projectKeys: Schema.Array(Schema.String),
  }),
);
export type ProjectGroup = (typeof ProjectGroups.Type)[number];
export const NO_PROJECT_GROUPS: ReadonlyArray<ProjectGroup> = [];

/** Moves a project into a group, or out of every group with null. */
export function moveProjectToGroup(
  groups: ReadonlyArray<ProjectGroup>,
  projectKey: string,
  groupId: string | null,
): ReadonlyArray<ProjectGroup> {
  return groups
    .map((group) => {
      const others = group.projectKeys.filter((key) => key !== projectKey);
      return { ...group, projectKeys: group.id === groupId ? [...others, projectKey] : others };
    })
    .filter((group) => group.projectKeys.length > 0);
}

/** Puts a project in the group with this name, whatever its case, and makes the group if needed. */
export function moveProjectToNamedGroup(
  groups: ReadonlyArray<ProjectGroup>,
  projectKey: string,
  name: string,
  newId: string,
): ReadonlyArray<ProjectGroup> {
  const known = groups.find((group) => group.name.toLowerCase() === name.toLowerCase());
  return known
    ? moveProjectToGroup(groups, projectKey, known.id)
    : moveProjectToGroup([...groups, { id: newId, name, projectKeys: [] }], projectKey, newId);
}

/** Swaps a group with the next one up (-1) or down (1) of those in `shownIds`. */
export function shiftProjectGroup(
  groups: ReadonlyArray<ProjectGroup>,
  shownIds: ReadonlyArray<string>,
  groupId: string,
  step: -1 | 1,
): ReadonlyArray<ProjectGroup> {
  const otherId = shownIds[shownIds.indexOf(groupId) + step];
  const from = groups.findIndex((group) => group.id === groupId);
  const to = groups.findIndex((group) => group.id === otherId);
  if (from === -1 || to === -1) return groups;
  const next = [...groups];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

/** Splits the rail's projects: grouped ones go to their group's folder, pinned or not. */
export function splitByProjectGroup<T extends { readonly projectKey: string }>(
  projects: { readonly pinned: ReadonlyArray<T>; readonly others: ReadonlyArray<T> },
  groups: ReadonlyArray<ProjectGroup>,
) {
  const all = new Map(
    [...projects.pinned, ...projects.others].map((project) => [project.projectKey, project]),
  );
  const grouped = new Set(groups.flatMap((group) => group.projectKeys));
  const loose = (project: T) => !grouped.has(project.projectKey);
  return {
    pinned: projects.pinned.filter(loose),
    // A group whose projects are all on a disconnected device waits off the rail.
    folders: groups
      .map((group) => ({
        group,
        projects: group.projectKeys.flatMap((key) => all.get(key) ?? []),
      }))
      .filter((folder) => folder.projects.length > 0),
    others: projects.others.filter(loose),
  };
}
