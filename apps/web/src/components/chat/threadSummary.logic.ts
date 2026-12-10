// Fork-only. The agent ends a reply with `<!-- t3-summary ... -->` holding `summary:`, `status:`,
// `next: owner | action`, a `steps:` list of `- done|doing|todo: text` and an optional `facts:`
// list of `- Label: value`. Chat markdown renders
// HTML comments invisibly, so the block shows only in the Summary section.

export type ThreadSummaryStatus = "working" | "blocked" | "done" | "paused";
export type ThreadSummaryStepState = "done" | "doing" | "todo";

export interface ThreadSummaryStep {
  readonly state: ThreadSummaryStepState;
  readonly text: string;
}

export interface ThreadSummary {
  readonly summary: string | null;
  readonly status: ThreadSummaryStatus | null;
  readonly next: { readonly owner: string | null; readonly action: string } | null;
  readonly steps: ReadonlyArray<ThreadSummaryStep>;
  readonly facts: ReadonlyArray<{ readonly label: string; readonly value: string }>;
}

// A block starts its own line; one shown as an example inside code is not the agent's summary.
const BLOCK = /^ {0,3}<!--\s*t3-summary\b([\s\S]*?)-->/gm;
const FENCED_CODE = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[^\n]*$|(?![\s\S]))/gm;
const INLINE_CODE = /(`+)[^`\n][^\n]*?\1/g;
const MAX_STEPS = 20;

const STATUSES: Record<string, ThreadSummaryStatus> = {
  working: "working",
  in_progress: "working",
  blocked: "blocked",
  waiting: "blocked",
  done: "done",
  complete: "done",
  completed: "done",
  paused: "paused",
  idle: "paused",
};

const STEP_STATES: Record<string, ThreadSummaryStepState> = {
  done: "done",
  x: "done",
  doing: "doing",
  running: "doing",
  todo: "todo",
  pending: "todo",
};

/** The last summary block in `text`, or null when it has none or the block is empty. */
export function parseThreadSummary(text: string): ThreadSummary | null {
  if (!text.includes("t3-summary")) return null;
  // Code is blanked at the same length, so a block found outside code is read from the original
  // text and keeps backticked names in its values.
  const blank = (code: string) => code.replace(/[^\n]/g, " ");
  const prose = text.replace(FENCED_CODE, blank).replace(INLINE_CODE, blank);
  const match = [...prose.matchAll(BLOCK)].at(-1);
  if (match === undefined) return null;
  const body = text.slice(match.index, match.index + match[0].length).replace(BLOCK, "$1");

  let summary: string | null = null;
  let status: ThreadSummaryStatus | null = null;
  let next: ThreadSummary["next"] = null;
  const steps: ThreadSummaryStep[] = [];
  const facts: { label: string; value: string }[] = [];
  let list: "steps" | "facts" = "steps";

  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (line.length === 0) continue;
    if (/^[-*]\s/.test(line) && list === "facts") {
      const fact = /^[-*]\s+([^:]+?)\s*:\s*(.+)$/.exec(line);
      if (fact && facts.length < MAX_STEPS) facts.push({ label: fact[1]!, value: fact[2]!.trim() });
      continue;
    }
    if (/^[-*]\s/.test(line)) {
      const item = line.slice(1).trim();
      // "done: Audited ticket"; any other prefix, as in "Patched: otp.ts", is part of the text.
      const marked = /^(\w+)\s*:\s*(.+)$/.exec(item);
      const state = marked ? STEP_STATES[marked[1]!.toLowerCase()] : undefined;
      // Keys are the step text, so a repeated step is dropped.
      const text = state ? marked![2]!.trim() : item;
      if (text.length > 0 && steps.length < MAX_STEPS && !steps.some((s) => s.text === text)) {
        steps.push({ state: state ?? "done", text });
      }
      continue;
    }
    const field = /^(\w+)\s*:\s*(.*)$/.exec(line);
    if (!field) continue;
    const value = field[2]!.trim();
    switch (field[1]!.toLowerCase()) {
      case "steps":
        list = "steps";
        break;
      case "facts":
        list = "facts";
        break;
      case "summary":
        summary = value.length > 0 ? value : null;
        break;
      case "status":
        status = STATUSES[value.toLowerCase().replace(/[\s-]+/g, "_")] ?? null;
        break;
      case "next": {
        const split = value.indexOf("|");
        const owner = split < 0 ? "" : value.slice(0, split).trim();
        const action = (split < 0 ? value : value.slice(split + 1)).trim();
        next = action.length > 0 ? { owner: owner.length > 0 ? owner : null, action } : null;
        break;
      }
    }
  }

  return summary === null &&
    status === null &&
    next === null &&
    steps.length === 0 &&
    facts.length === 0
    ? null
    : { summary, status, next, steps, facts };
}

interface SummaryCandidate {
  readonly item: { readonly type: string; readonly status: string; readonly text?: string };
}

/**
 * The newest finished assistant message that carries a summary. A turn's earlier messages and a
 * reply still streaming have none, so the previous summary stays until the next one lands.
 */
export function latestThreadSummary(items: ReadonlyArray<SummaryCandidate>): ThreadSummary | null {
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index]!.item;
    if (item.type !== "assistant_message" || item.status !== "completed") continue;
    const summary = item.text === undefined ? null : parseThreadSummary(item.text);
    if (summary) return summary;
  }
  return null;
}
