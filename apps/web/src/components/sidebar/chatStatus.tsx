// Fork-only: shows each chat's status as a colored dot on its sidebar row.
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react";
import { useEffect } from "react";
import { create } from "zustand";

import { cn } from "../../lib/utils";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import {
  CHAT_STATUS_PATH,
  keepUnchangedRecords,
  mostUrgentStatus,
  parseChatStatusFile,
  resolveChatStatus,
  type ChatStatus,
  type ChatStatusRecords,
} from "./chatStatus.logic";
import { readHostFile } from "./portfolioRequests";

const REFRESH_MS = 5_000;

const useChatStatusStore = create<{ readonly records: ChatStatusRecords }>(() => ({
  records: new Map(),
}));

/** Keeps the records fresh while the window is visible. Mounted once, by the project rail. */
export function useChatStatusRefresh() {
  const environmentId = useAtomValue(localEnvironmentIdAtom) as EnvironmentId | null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls a file agents rewrite outside T3, which no store can observe
  useEffect(() => {
    if (environmentId === null) return;
    let cancelled = false;
    let lastContents: string | null = null;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void readHostFile(environmentId, CHAT_STATUS_PATH).then((contents) => {
        // A failed read keeps the last known colors.
        if (cancelled || contents === null || contents === lastContents) return;
        const next = parseChatStatusFile(contents);
        if (next === null) return;
        lastContents = contents;
        useChatStatusStore.setState((state) => {
          const records = keepUnchangedRecords(state.records, next);
          return records === state.records ? state : { records };
        });
      });
    };
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [environmentId]);
}

export function useChatStatusRecords(): ChatStatusRecords {
  return useChatStatusStore((state) => state.records);
}

function useChatStatus(thread: EnvironmentThreadShell): ChatStatus | null {
  return resolveChatStatus(
    thread,
    useChatStatusStore((state) => state.records.get(thread.id)),
  );
}

function useStatusWords() {
  const gt = useGT();
  return (status: ChatStatus, owner: string | null) => {
    switch (status) {
      case "needsYou":
        return gt`Needs you`;
      case "working":
        return gt`Working`;
      case "waiting":
        return owner === null ? gt`Waiting on someone` : gt`Waiting on ${{ owner }}`;
      case "done":
        return gt`Finished`;
    }
  };
}

/** The status in words, for the row's accessible name. */
export function useChatStatusLabel(thread: EnvironmentThreadShell): string | null {
  const words = useStatusWords();
  const status = useChatStatus(thread);
  const owner = useChatStatusStore((state) => state.records.get(thread.id)?.owner ?? null);
  return status === null ? null : words(status, owner);
}

/** Room on a row's right for the dot, kept on every row so their ends line up. */
export const CHAT_STATUS_GUTTER = "pe-5";

const COLOR: Record<ChatStatus, string> = {
  needsYou: "bg-destructive",
  working: "bg-warning",
  waiting: "bg-info",
  done: "bg-success",
};

export function ChatStatusDot({ status }: { readonly status: ChatStatus | null }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        status === null ? "bg-border" : COLOR[status],
      )}
    />
  );
}

/**
 * The status dot in a row's right gutter, plus a soft tint over a row that needs you. The row must
 * be `relative`, and leave the gutter free with `CHAT_STATUS_GUTTER`.
 */
export function ChatStatusMark({ thread }: { readonly thread: EnvironmentThreadShell }) {
  const status = useChatStatus(thread);
  if (status === null) return null;
  return (
    <>
      {status === "needsYou" ? (
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-destructive/10" />
      ) : null}
      <span
        aria-hidden
        data-chat-status={status}
        className={cn(
          "pointer-events-none absolute end-1.5 top-1/2 size-1.75 -translate-y-1/2 rounded-full",
          COLOR[status],
        )}
      />
    </>
  );
}

/** A collapsed group's dot: the most urgent status inside. */
export function ChatStatusGroupMark({
  threads,
}: {
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
}) {
  const words = useStatusWords();
  const status = useChatStatusStore((state) =>
    mostUrgentStatus(
      threads.map((thread) => resolveChatStatus(thread, state.records.get(thread.id))),
    ),
  );
  if (status === null) return null;
  return (
    <>
      <span
        aria-hidden
        data-chat-status={status}
        className={cn(
          // The heading's button starts 4px down, so its middle is 2px below the row's.
          "pointer-events-none absolute end-1.5 top-[calc(50%+2px)] size-1.75 -translate-y-1/2 rounded-full",
          COLOR[status],
        )}
      />
      <span className="sr-only">{words(status, null)}</span>
    </>
  );
}

/** The status in words, and the next step when someone has to take it. */
function useChatStatusText(thread: EnvironmentThreadShell): string | null {
  const label = useChatStatusLabel(thread);
  const status = useChatStatus(thread);
  const next = useChatStatusStore((state) => state.records.get(thread.id)?.next ?? null);
  return label !== null && next !== null && (status === "needsYou" || status === "waiting")
    ? `${label} · ${next.replace(/\*\*|`/g, "")}`
    : label;
}

/** The hover card's line: the status in words and the chat's next step. */
export function ChatStatusDetail({ thread }: { readonly thread: EnvironmentThreadShell }) {
  const text = useChatStatusText(thread);
  const status = useChatStatus(thread);
  if (text === null) return null;
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <span className="flex w-3 shrink-0 justify-center self-center">
        <ChatStatusDot status={status} />
      </span>
      <span className="line-clamp-2 min-w-0 text-foreground/75">{text}</span>
    </div>
  );
}
