// Fork-only. Reads dashboard.json, which the Portfolio map job writes every 15 minutes, into the
// lists the sidebar's Need you dashboard shows.

export interface PortfolioChat {
  readonly id: string;
  readonly project: string;
  readonly projectName: string;
  readonly title: string;
  readonly next: string;
  readonly url: string | null;
  readonly updated: number | null;
}

export interface PortfolioPing {
  readonly id: string;
  readonly source: string;
  readonly from: string;
  readonly chat: string;
  readonly ask: string;
  readonly url: string | null;
  readonly received: number | null;
}

export interface PortfolioFlag {
  readonly key: string;
  readonly url: string | null;
  readonly message: string;
  /** The Jira status the map recommends moving the ticket to, or null. */
  readonly move: string | null;
}

export interface PortfolioPullRequest {
  readonly id: number;
  readonly repo: string;
  readonly title: string;
  readonly url: string | null;
  readonly status: string | null;
}

export interface PortfolioDashboard {
  /** When the map job wrote the file, in epoch seconds. */
  readonly writtenAt: number;
  readonly pings: ReadonlyArray<PortfolioPing>;
  readonly need: ReadonlyArray<PortfolioChat>;
  readonly working: ReadonlyArray<PortfolioChat>;
  readonly flags: ReadonlyArray<PortfolioFlag>;
  readonly pullRequests: ReadonlyArray<PortfolioPullRequest>;
}

export const PORTFOLIO_DASHBOARD_PATH = "~/Documents/Knowledge/Portfolio/dashboard.json";

/** Plain one-line text: markdown links keep their label, and code and bold marks go. */
export function plainText(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The thread a `t3code://threads/<environment>/<thread>` link opens, or null. */
export function threadFromUrl(
  url: string | null,
): { readonly environmentId: string; readonly threadId: string } | null {
  const match = url ? /^t3code:\/\/threads\/([^/?#]+)\/([^/?#]+)/.exec(url) : null;
  if (!match) return null;
  try {
    return {
      environmentId: decodeURIComponent(match[1]!),
      threadId: decodeURIComponent(match[2]!),
    };
  } catch {
    return null;
  }
}

/** A short age such as 17m, 11h or 2d; empty when the time is unknown. */
export function shortAge(now: number, then: number | null): string {
  if (then === null) return "";
  const minutes = Math.max(0, Math.round((now - then) / 60));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / (60 * 24))}d`;
}

/** Pull request titles carry a "[Type][Author]" prefix that says nothing in a list of your own. */
export function pullRequestLabel(title: string): string {
  return title.replace(/^(?:\[[^\]]*\]\s*)+/, "").trim() || title;
}

const str = (value: unknown) => (typeof value === "string" ? value : "");
const text = (value: unknown) => plainText(str(value));
const link = (value: unknown) => str(value) || null;
// The job writes some times as numbers and some as digit strings.
const seconds = (value: unknown) => {
  const number = typeof value === "string" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : null;
};
const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> => typeof item === "object" && item !== null,
      )
    : [];

function chats(value: unknown): PortfolioChat[] {
  return records(value)
    .filter((chat) => str(chat.title))
    .map((chat) => ({
      id: str(chat.id),
      project: str(chat.project),
      projectName: str(chat.name),
      title: text(chat.title),
      next: text(chat.next),
      url: link(chat.url),
      updated: seconds(chat.updated),
    }));
}

/** The dashboard file's contents, or null when it is not the shape the map job writes. */
export function parsePortfolioDashboard(contents: string): PortfolioDashboard | null {
  let data: unknown;
  try {
    data = JSON.parse(contents);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const record = data as Record<string, unknown>;
  const writtenAt = seconds(record.now);
  if (writtenAt === null || !Array.isArray(record.need)) return null;
  return {
    writtenAt,
    pings: records(record.pings).map((ping) => ({
      id: str(ping.id),
      source: str(ping.source),
      from: str(ping.from),
      chat: str(ping.chat),
      ask: text(ping.ask),
      url: link(ping.url),
      received: seconds(ping.received),
    })),
    need: chats(record.need),
    working: chats(record.working),
    flags: records(record.flags)
      .filter((flag) => str(flag.key))
      .map((flag) => ({
        key: str(flag.key),
        url: link(flag.url),
        message: text(flag.msg),
        move: link(flag.move),
      })),
    pullRequests: records(record.prs)
      .filter((pull) => typeof pull.id === "number")
      .map((pull) => ({
        id: pull.id as number,
        repo: str(pull.repo),
        title: pullRequestLabel(str(pull.title)),
        url: link(pull.url),
        status: link(pull.status),
      })),
  };
}
