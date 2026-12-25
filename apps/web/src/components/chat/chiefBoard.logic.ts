// Fork-only. A chief thread leads a thread group of the same name (the threads it launched join
// that group), so its card can list those threads as a board.
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

import type { ChatStatus } from "../sidebar/chatStatus.logic";

export type ChiefBoardState = "needsYou" | "working" | "open" | "settled";

export interface ChiefBoardRow {
  readonly thread: EnvironmentThreadShell;
  readonly status: ChatStatus | null;
  readonly state: ChiefBoardState;
}

const STATE_ORDER: Record<ChiefBoardState, number> = {
  needsYou: 0,
  working: 1,
  open: 2,
  settled: 3,
};

/** The group a thread leads: its group shares the thread's title. */
export function ledGroupId(thread: Pick<EnvironmentThreadShell, "title" | "group">): string | null {
  const group = thread.group;
  return group && group.name.trim() === thread.title.trim() ? group.id : null;
}

export function isSettledThread(
  thread: Pick<EnvironmentThreadShell, "settledOverride" | "settledAt">,
): boolean {
  return (
    thread.settledOverride === "settled" ||
    (thread.settledOverride !== "active" && thread.settledAt != null)
  );
}

/** The group's other threads, those needing you first, then working, then newest. */
export function chiefBoardRows(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  lead: Pick<EnvironmentThreadShell, "id" | "environmentId">,
  groupId: string,
  isWorking: (thread: EnvironmentThreadShell) => boolean,
  statusOf: (thread: EnvironmentThreadShell) => ChatStatus | null,
): ChiefBoardRow[] {
  const rows: ChiefBoardRow[] = [];
  for (const thread of threads) {
    if (thread.group?.id !== groupId || thread.archivedAt != null) continue;
    if (thread.id === lead.id && thread.environmentId === lead.environmentId) continue;
    const status = statusOf(thread);
    const state: ChiefBoardState =
      status === "needsYou"
        ? "needsYou"
        : isWorking(thread)
          ? "working"
          : isSettledThread(thread)
            ? "settled"
            : "open";
    rows.push({ thread, status, state });
  }
  return rows.sort(
    (a, b) =>
      STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
      b.thread.updatedAt.localeCompare(a.thread.updatedAt),
  );
}
