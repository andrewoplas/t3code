// Fork-only: shows the summary block the agent leaves in its replies; see threadSummary.logic.ts.
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useAtomValue } from "@effect/atom-react";
import * as Atom from "effect/reactivity/Atom";
import { CheckIcon, ChevronRightIcon, CircleDotIcon, CircleIcon } from "lucide-react";
import { msg, useGT, useMessages, type Msg } from "gt-react";
import { useState } from "react";

import { cn } from "../../lib/utils";
import { environmentThreadDetails } from "../../state/threads";
import { Badge } from "../ui/badge";
import { useSectionOpen } from "./ThreadDetailsCollapsible";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import {
  latestThreadSummary,
  originalAsk,
  type ThreadSummary,
  type ThreadSummaryStatus,
  type ThreadSummaryStepState,
} from "./threadSummary.logic";

const STATUS = {
  working: { label: msg({ context: "agent summary status" })`Working`, variant: "warning" },
  blocked: { label: msg({ context: "agent summary status" })`Needs you`, variant: "error" },
  done: { label: msg({ context: "agent summary status" })`Done`, variant: "success" },
  paused: { label: msg({ context: "agent summary status" })`Paused`, variant: "secondary" },
} satisfies Record<
  ThreadSummaryStatus,
  { label: string | Msg; variant: "warning" | "error" | "success" | "secondary" }
>;

const STEP_LABEL = {
  done: msg({ context: "agent summary step" })`Done`,
  doing: msg({ context: "agent summary step" })`In progress`,
  todo: msg({ context: "agent summary step" })`To do`,
} satisfies Record<ThreadSummaryStepState, string | Msg>;

// The full items move with every streamed token, but a finished message keeps its object, so
// each one is parsed once and the card re-renders only when a new summary lands.
const parsedMessages = new WeakMap<object, ThreadSummary | null>();
const threadSummaryAtomFamily = Atom.family((key: string) => {
  const [environmentId, threadId] = key.split("\u0000") as [string, string];
  const ref = { environmentId, threadId } as ScopedThreadRef;
  return Atom.make((get) => {
    const items = get(environmentThreadDetails.visibleTurnItemsAtom(ref));
    let latest: ThreadSummary | null = null;
    for (let index = items.length - 1; index >= 0; index--) {
      const item = items[index]!.item;
      if (item.type !== "assistant_message" || item.status !== "completed") continue;
      let summary = parsedMessages.get(item);
      if (summary === undefined) {
        summary = latestThreadSummary([{ item }]);
        parsedMessages.set(item, summary);
      }
      latest ??= summary;
      // A block without `about:` keeps the story an earlier one told.
      if (latest && summary?.about) return withAbout(latest, summary.about);
    }
    return latest;
  }).pipe(Atom.setIdleTTL(0), Atom.withLabel(`fork-thread-summary:${key}`));
});

// One object per summary, so the card still renders only when a new one lands.
const summariesWithAbout = new WeakMap<ThreadSummary, ThreadSummary>();
function withAbout(summary: ThreadSummary, about: string): ThreadSummary {
  if (summary.about !== null) return summary;
  const known = summariesWithAbout.get(summary);
  if (known?.about === about) return known;
  const next = { ...summary, about };
  summariesWithAbout.set(summary, next);
  return next;
}

/** The thread's first request, or null until its whole history is loaded. */
const originalAskAtomFamily = Atom.family((key: string) => {
  const [environmentId, threadId] = key.split("\u0000") as [string, string];
  const ref = { environmentId, threadId } as ScopedThreadRef;
  return Atom.make((get) => {
    if (get(environmentThreadDetails.historyAtom(ref)).hasMoreHistory) return null;
    const first = get(environmentThreadDetails.visibleTurnItemsAtom(ref)).find(
      ({ item }) => item.type === "user_message",
    )?.item;
    return first?.type === "user_message" ? originalAsk(first.text) : null;
  }).pipe(Atom.setIdleTTL(0), Atom.withLabel(`fork-thread-ask:${key}`));
});
const NO_ASK = Atom.make<string | null>(null);
/** About what four lines of the card hold. */
const ASK_PREVIEW_LENGTH = 170;

export function ThreadDetailsSummary({
  threadRef,
  compact,
}: {
  readonly threadRef: ScopedThreadRef;
  readonly compact: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const [open, toggle] = useSectionOpen("summary", true);
  const [stepsOpen, toggleSteps] = useSectionOpen("summarySteps", false);
  const key = `${threadRef.environmentId}\u0000${threadRef.threadId}`;
  const summary = useAtomValue(threadSummaryAtomFamily(key));
  const ask = useAtomValue(
    summary !== null && summary.about === null ? originalAskAtomFamily(key) : NO_ASK,
  );
  if (summary === null) return null;

  const status = summary.status ? STATUS[summary.status] : null;
  const badge = status ? (
    <Badge size="sm" variant={status.variant}>
      {m(status.label)}
    </Badge>
  ) : null;
  const done = summary.steps.filter((step) => step.state === "done").length;
  // Collapsed, the list keeps only the step in progress, else the next one to do.
  const current =
    summary.steps.find((step) => step.state === "doing") ??
    summary.steps.find((step) => step.state === "todo");
  const shownSteps = stepsOpen ? summary.steps : current ? [current] : [];

  if (compact) {
    return (
      <ThreadDetailsSection
        headingId="thread-details-summary-heading"
        title={gt`Summary`}
        showHeading={false}
        data-thread-details-compact-rows
      >
        <div className="flex h-6 min-w-0 items-center gap-2 px-2.5 text-xs">
          <span className="min-w-0 flex-1 truncate text-foreground/80">
            {summary.summary ?? summary.next?.action ?? gt`Summary`}
          </span>
          {badge}
        </div>
      </ThreadDetailsSection>
    );
  }

  return (
    <ThreadDetailsSection
      headingId="thread-details-summary-heading"
      title={gt`Summary`}
      showHeading={false}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? gt`Collapse summary` : gt`Expand summary`}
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
        <span className="min-w-0 flex-1 truncate">{gt`Summary`}</span>
        {badge}
      </button>
      <div className={cn("flex flex-col gap-2 px-2.5 text-xs", !open && "hidden")}>
        {summary.about ? (
          <p className="wrap-anywhere text-foreground/90">{summary.about}</p>
        ) : ask ? (
          <OriginalAsk key={key} ask={ask} />
        ) : null}
        {summary.summary ? (
          summary.about || ask ? (
            <p className="wrap-anywhere text-muted-foreground">
              <span className="font-medium text-foreground/80">
                {gt({ context: "where a thread stands" })`Now`}
              </span>{" "}
              {summary.summary}
            </p>
          ) : (
            <p className="wrap-anywhere text-foreground/90">{summary.summary}</p>
          )
        ) : null}
        {summary.next ? (
          <p className="wrap-anywhere text-muted-foreground">
            <span className="font-medium text-foreground/80">
              {summary.next.owner ? gt`Next (${{ owner: summary.next.owner }})` : gt`Next`}
            </span>{" "}
            {summary.next.action}
          </p>
        ) : null}
        {summary.facts.length > 0 ? (
          <dl className="flex flex-col gap-1.5">
            {summary.facts.map((fact) => (
              <div key={fact.label} className="min-w-0">
                <dt className="text-2xs text-muted-foreground">{fact.label}</dt>
                <dd className="wrap-anywhere text-foreground/90">{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {summary.steps.length > 0 ? (
          <div className="flex flex-col">
            <button
              type="button"
              aria-expanded={stepsOpen}
              aria-label={
                stepsOpen
                  ? gt`Collapse steps, ${{ done }} of ${{ total: summary.steps.length }} done`
                  : gt`Expand steps, ${{ done }} of ${{ total: summary.steps.length }} done`
              }
              onClick={toggleSteps}
              className="flex items-center gap-1 py-1 text-left text-2xs text-muted-foreground select-none hover:text-foreground"
            >
              <ChevronRightIcon
                aria-hidden
                className={cn("size-3 shrink-0 transition-transform", stepsOpen && "rotate-90")}
              />
              <span className="flex-1">{gt`Steps`}</span>
              <span
                className={cn(
                  "tabular-nums",
                  done === summary.steps.length && "text-success-foreground",
                )}
              >
                {done}/{summary.steps.length}
              </span>
            </button>
            {!stepsOpen && !current ? (
              <p className="py-1 text-muted-foreground/60">{gt`All done`}</p>
            ) : null}
            <ul className="flex max-h-56 flex-col overflow-y-auto">
              {shownSteps.map((step) => (
                <li key={step.text} className="flex min-w-0 items-start gap-2 py-1">
                  <span
                    aria-hidden
                    className={cn(
                      "flex h-4 shrink-0 items-center [&>svg]:size-3.5",
                      step.state === "done"
                        ? "text-success"
                        : step.state === "doing"
                          ? "text-primary"
                          : "text-muted-foreground/40",
                    )}
                  >
                    {step.state === "done" ? (
                      <CheckIcon />
                    ) : step.state === "doing" ? (
                      <CircleDotIcon />
                    ) : (
                      <CircleIcon />
                    )}
                  </span>
                  <span
                    className={cn(
                      "min-w-0 flex-1 wrap-anywhere",
                      step.state === "done"
                        ? "text-muted-foreground/70"
                        : step.state === "doing"
                          ? "text-foreground/90"
                          : "text-muted-foreground",
                    )}
                  >
                    <span className="sr-only">{m(STEP_LABEL[step.state])}: </span>
                    {step.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </ThreadDetailsSection>
  );
}

function OriginalAsk({ ask }: { readonly ask: string }) {
  const gt = useGT();
  const [all, setAll] = useState(false);
  const long = ask.length > ASK_PREVIEW_LENGTH;
  return (
    <div className="border-s-2 border-border ps-2">
      <div className="text-2xs text-muted-foreground">{gt`Original request`}</div>
      <p className={cn("wrap-anywhere text-foreground/90", long && !all && "line-clamp-4")}>
        {ask}
      </p>
      {long ? (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll((value) => !value)}
          className="text-2xs text-muted-foreground hover:text-foreground"
        >
          {all ? gt`Show less` : gt`Show more`}
        </button>
      ) : null}
    </div>
  );
}
