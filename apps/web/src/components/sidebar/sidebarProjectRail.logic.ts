// Fork-only. What the project rail lists, and which of its projects have a thread waiting.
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
  readonly archivedAt?: string | null;
  readonly hasPendingApprovals: boolean;
  readonly hasPendingUserInput: boolean;
}

/** Pinned projects, in the order the project menu lists them. */
export function railProjects<T extends RailGroup>(groups: ReadonlyArray<T>): T[] {
  return groups.filter((group) => group.pinned && !group.archived);
}

/** Keys of the projects with a thread waiting for an approval or an answer. */
export function projectsWaiting(
  groups: ReadonlyArray<RailGroup>,
  threads: ReadonlyArray<RailThread>,
): ReadonlySet<string> {
  const waitingProjects = new Set<string>();
  for (const thread of threads) {
    if (thread.archivedAt == null && (thread.hasPendingApprovals || thread.hasPendingUserInput)) {
      waitingProjects.add(`${thread.environmentId}:${thread.projectId}`);
    }
  }
  return new Set(
    groups
      .filter((group) =>
        group.memberProjectRefs.some((ref) =>
          waitingProjects.has(`${ref.environmentId}:${ref.projectId}`),
        ),
      )
      .map((group) => group.projectKey),
  );
}

/** A click shows only that project, or all again on the one already shown alone. */
export function railSelection(selected: ReadonlyArray<string>, clicked: string): string[] {
  return selected.length === 1 && selected[0] === clicked ? [] : [clicked];
}
