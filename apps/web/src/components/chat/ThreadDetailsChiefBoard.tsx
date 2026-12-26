// Fork-only: in a chief thread, lists the threads it launched (its group's other threads).
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { arrayElementsEqual } from "@t3tools/client-runtime/state/entities";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import * as Atom from "effect/reactivity/Atom";
import { ChevronRightIcon, LoaderCircleIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useState } from "react";

import { cn } from "../../lib/utils";
import { useQuietThreadShell } from "../../state/entities";
import { environmentThreadShells } from "../../state/threads";
import { buildThreadRouteParams } from "../../threadRoutes";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { ChatStatusDot, useChatStatusRecords } from "../sidebar/chatStatus";
import { resolveChatStatus } from "../sidebar/chatStatus.logic";
import { useSectionOpen } from "./ThreadDetailsCollapsible";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import { chiefBoardRows, ledGroupId, type ChiefBoardRow } from "./chiefBoard.logic";

// Every shell change anywhere rebuilds the list; the group's slice is reused while its threads
// stay the same objects, so the card re-renders only when one of them changes.
const groupThreadsAtomFamily = Atom.family((groupId: string) => {
  let previous: ReadonlyArray<EnvironmentThreadShell> = [];
  return Atom.make((get) => {
    const next = get(environmentThreadShells.threadShellsAtom).filter(
      (thread) => thread.group?.id === groupId,
    );
    if (!arrayElementsEqual(previous, next)) previous = next;
    return previous;
  }).pipe(Atom.setIdleTTL(0), Atom.withLabel(`fork-chief-board:${groupId}`));
});
const NO_THREADS = Atom.make<ReadonlyArray<EnvironmentThreadShell>>([]);

export function ThreadDetailsChiefBoard({ threadRef }: { readonly threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const lead = useQuietThreadShell(threadRef);
  const groupId = lead ? ledGroupId(lead) : null;
  const threads = useAtomValue(groupId ? groupThreadsAtomFamily(groupId) : NO_THREADS);
  const records = useChatStatusRecords();
  const [open, toggle] = useSectionOpen("chiefBoard", true);
  const [showSettled, setShowSettled] = useState(false);
  if (!lead || !groupId) return null;

  const rows = chiefBoardRows(threads, lead, groupId, isThreadWorking, (thread) =>
    resolveChatStatus(thread, records.get(thread.id)),
  );
  if (rows.length === 0) return null;
  const active = rows.filter((row) => row.state !== "settled");
  const settled = rows.length - active.length;
  const needsYou = rows.filter((row) => row.state === "needsYou").length;

  return (
    <ThreadDetailsSection
      headingId="thread-details-chief-board-heading"
      title={gt`Threads`}
      showHeading={false}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? gt`Collapse threads` : gt`Expand threads`}
        onClick={toggle}
        // The section's own padding is pulled back, so a collapsed header lines up with the card's other rows.
        className={cn(
          "-mt-2 flex h-8 w-full min-w-0 items-center gap-1.5 px-2 text-left text-2xs font-medium text-muted-foreground select-none hover:text-foreground",
          open ? "mb-1" : "-mb-2.5",
        )}
      >
        <ChevronRightIcon
          aria-hidden
          className={cn("size-3 shrink-0 transition-transform", open && "rotate-90")}
        />
        <span className="min-w-0 flex-1 truncate">{gt`Threads`}</span>
        <span className="shrink-0 tabular-nums">
          {needsYou > 0
            ? gt`${{ needsYou }} need you · ${{ active: active.length }} open`
            : gt`${{ active: active.length }} open`}
        </span>
      </button>
      <ul className={cn("flex max-h-72 flex-col overflow-y-auto text-xs", !open && "hidden")}>
        {active.length === 0 ? (
          <li className="px-2.5 py-1 text-muted-foreground/60">{gt`Nothing open`}</li>
        ) : null}
        {(showSettled ? rows : active).map((row) => (
          <BoardRow key={`${row.thread.environmentId}:${row.thread.id}`} row={row} />
        ))}
        {settled > 0 ? (
          <li>
            <button
              type="button"
              onClick={() => setShowSettled((value) => !value)}
              className="px-2.5 py-1 text-2xs text-muted-foreground hover:text-foreground"
            >
              {showSettled ? gt`Hide settled` : gt`Show ${{ settled }} settled`}
            </button>
          </li>
        ) : null}
      </ul>
    </ThreadDetailsSection>
  );
}

function BoardRow({ row }: { readonly row: ChiefBoardRow }) {
  const gt = useGT();
  const navigate = useNavigate();
  const prs = row.thread.pullRequests.length;
  return (
    <li>
      <button
        type="button"
        onClick={() =>
          void navigate({
            to: "/$environmentId/$threadId",
            params: buildThreadRouteParams(scopeThreadRef(row.thread.environmentId, row.thread.id)),
          })
        }
        className={cn(
          "flex w-full min-w-0 items-center gap-2 rounded-md px-2.5 py-1 text-left hover:bg-accent/50",
          row.state === "settled" && "opacity-60",
        )}
      >
        <ChatStatusDot status={row.status} />
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            row.state === "needsYou" ? "font-medium text-foreground" : "text-foreground/80",
          )}
        >
          {row.thread.title}
        </span>
        {row.state === "working" ? (
          <LoaderCircleIcon
            aria-label={gt`Working`}
            className="size-3 shrink-0 animate-spin text-primary"
          />
        ) : null}
        {prs > 0 ? (
          <span
            aria-label={gt`${{ prs }} pull requests`}
            className="flex shrink-0 items-center gap-0.5 text-2xs text-muted-foreground"
          >
            <PullRequestGlyph.pullRequest aria-hidden className="size-3" />
            {prs}
          </span>
        ) : null}
      </button>
    </li>
  );
}
