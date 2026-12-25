// Fork-only. The status an agent gives its chat, which the sidebar shows as a color. The Portfolio map
// writes every chat's status to one file, so the sidebar, the map and "Need you" agree.
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { resolveThreadListRowStatus } from "@t3tools/client-runtime/state/thread-list";

import { isSettledThread } from "../chat/chiefBoard.logic";

export const CHAT_STATUS_PATH = "~/Documents/Knowledge/Portfolio/thread-status.json";

const RECORD_STATUSES = ["blocked", "working", "waiting", "done", "paused"] as const;

export interface ChatStatusRecord {
  readonly status: (typeof RECORD_STATUSES)[number];
  readonly owner: string | null;
  readonly next: string | null;
}

export type ChatStatus = "needsYou" | "working" | "waiting" | "done";

export type ChatStatusRecords = ReadonlyMap<string, ChatStatusRecord>;

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** The file's records by thread id, or null when it can't be read as one. */
export function parseChatStatusFile(contents: string): ChatStatusRecords | null {
  let threads: unknown;
  try {
    threads = (JSON.parse(contents) as { threads?: unknown } | null)?.threads;
  } catch {
    return null;
  }
  if (typeof threads !== "object" || threads === null) return null;
  const records = new Map<string, ChatStatusRecord>();
  for (const [id, value] of Object.entries(threads)) {
    const row = value as Partial<Record<keyof ChatStatusRecord, unknown>> | null;
    const status = RECORD_STATUSES.find((known) => known === row?.status);
    if (status) records.set(id, { status, owner: text(row?.owner), next: text(row?.next) });
  }
  return records;
}

/** `next`, holding on to each record that did not change, so only rows with news render again. */
export function keepUnchangedRecords(
  previous: ChatStatusRecords,
  next: ChatStatusRecords,
): ChatStatusRecords {
  let changed = previous.size !== next.size;
  const kept = new Map<string, ChatStatusRecord>();
  for (const [id, record] of next) {
    const old = previous.get(id);
    const same =
      old !== undefined &&
      old.status === record.status &&
      old.owner === record.owner &&
      old.next === record.next;
    if (!same) changed = true;
    kept.set(id, same ? old : record);
  }
  return changed ? kept : previous;
}

const FROM_RECORD: Record<ChatStatusRecord["status"], ChatStatus | null> = {
  blocked: "needsYou",
  working: "working",
  waiting: "waiting",
  done: "done",
  paused: null,
};
const FROM_CIRCLE: Readonly<Record<string, ChatStatus>> = {
  "🔴": "needsYou",
  "🟡": "working",
  "🟢": "done",
};

/**
 * What T3 sees live comes first: a request waits on you, and a running turn is work. Then the
 * agent's own record, then a circle still on the title, which is all a chat on another machine has.
 * Settled and archived threads are out of the way and show none.
 */
export function resolveChatStatus(
  thread: EnvironmentThreadShell,
  record: ChatStatusRecord | undefined,
): ChatStatus | null {
  if (thread.archivedAt != null || isSettledThread(thread)) return null;
  switch (resolveThreadListRowStatus(thread)) {
    case "input":
    case "approval":
    case "request":
    case "limited":
      return "needsYou";
    case "preparing":
    case "working":
      return "working";
  }
  if (record) return FROM_RECORD[record.status];
  return FROM_CIRCLE[[...thread.source.title.trimStart()][0] ?? ""] ?? null;
}

const URGENCY: ReadonlyArray<ChatStatus> = ["needsYou", "working", "waiting", "done"];

/** The status a collapsed group shows: the most urgent one inside it. */
export function mostUrgentStatus(statuses: ReadonlyArray<ChatStatus | null>): ChatStatus | null {
  return URGENCY.find((status) => statuses.includes(status)) ?? null;
}
