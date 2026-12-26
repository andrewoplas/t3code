// Fork-only. The threads Drew watches, by `<environment>:<thread>` key, kept in this browser. They can
// be in any project and on any machine.
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import * as Schema from "effect/Schema";

import { readLocalStorageValue, writeLocalStorageValue } from "../../hooks/useLocalStorage";
import type { ChatStatus } from "./chatStatus.logic";

export const WATCHED_THREADS_KEY = "t3code:fork:watched-threads";
export const WatchedThreadKeys = Schema.Array(Schema.String);
export const NO_WATCHED_THREADS: ReadonlyArray<string> = [];

export function isThreadWatched(ref: ScopedThreadRef): boolean {
  return readLocalStorageValue(WATCHED_THREADS_KEY, NO_WATCHED_THREADS, WatchedThreadKeys).includes(
    scopedThreadKey(ref),
  );
}

export function setThreadWatched(ref: ScopedThreadRef, watched: boolean): void {
  const key = scopedThreadKey(ref);
  writeLocalStorageValue(
    WATCHED_THREADS_KEY,
    (keys) => {
      const others = keys.filter((other) => other !== key);
      return watched ? [...others, key] : others;
    },
    NO_WATCHED_THREADS,
    WatchedThreadKeys,
  );
}

/** The watched threads T3 has loaded. An archived one leaves the list, and returns if restored. */
export function watchedThreads(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  keys: ReadonlySet<string>,
): EnvironmentThreadShell[] {
  if (keys.size === 0) return [];
  return threads.filter(
    (thread) =>
      thread.archivedAt == null &&
      keys.has(scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))),
  );
}

const ORDER: ReadonlyArray<ChatStatus | null> = ["needsYou", "waiting", "working", "done", null];

/** Those needing you first, then waiting, working and finished ones; newest first within each. */
export function orderWatchedThreads(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  statusOf: (thread: EnvironmentThreadShell) => ChatStatus | null,
): EnvironmentThreadShell[] {
  const rank = new Map(threads.map((thread) => [thread, ORDER.indexOf(statusOf(thread))]));
  return threads.toSorted(
    (a, b) => rank.get(a)! - rank.get(b)! || b.updatedAt.localeCompare(a.updatedAt),
  );
}
