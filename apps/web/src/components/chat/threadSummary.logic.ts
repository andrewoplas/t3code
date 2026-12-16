// Fork-only. The agent ends a reply with `<!-- t3-summary ... -->` holding `about:`, `summary:`,
// `status:`, `next: owner | action`, a `steps:` list of `- done|doing|todo: text` and an optional
// `facts:` list of `- Label: value`. Chat markdown renders HTML comments invisibly.

export type ThreadSummaryStatus = "working" | "blocked" | "done" | "paused";
export type ThreadSummaryStepState = "done" | "doing" | "todo";

export interface ThreadSummaryStep {
  readonly state: ThreadSummaryStepState;
  readonly text: string;
}

export interface ThreadSummary {
  /** The story behind the thread: who needs what, and why. */
  readonly about: string | null;
  /** Where the thread stands, in one line. */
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

  // The two prose fields may wrap onto more lines.
  const written = { about: "", summary: "" };
  let wrapping: keyof typeof written | null = null;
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
    const field = /^(about|summary|status|next|steps|facts)\s*:\s*(.*)$/i.exec(line);
    if (!field) {
      if (wrapping) written[wrapping] += ` ${line}`;
      continue;
    }
    const value = field[2]!.trim();
    wrapping = null;
    switch (field[1]!.toLowerCase()) {
      case "about":
        written.about = value;
        wrapping = "about";
        break;
      case "steps":
        list = "steps";
        break;
      case "facts":
        list = "facts";
        break;
      case "summary":
        written.summary = value;
        wrapping = "summary";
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

  const about = written.about.trim() || null;
  const summary = written.summary.trim() || null;
  return about === null &&
    summary === null &&
    status === null &&
    next === null &&
    steps.length === 0 &&
    facts.length === 0
    ? null
    : { about, summary, status, next, steps, facts };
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

/**
 * The first request of a thread as short plain text, for threads whose agent wrote no `about:`.
 * Attached context, chip references and quote marks say nothing about the request.
 */
export function originalAsk(text: string): string | null {
  const plain = text
    .replace(/<(t3_context|assistant_citations|system-reminder)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/\[Thread: ([^;\]]+)(?:;[^\]]*)?\]/g, "$1")
    .replace(/\[(?:Image|File)[^\]]*\]/gi, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:>\s?)+/gm, "")
    .replace(/[`*]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > 0 ? plain : null;
}
