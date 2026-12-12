// Fork-only. Reads dashboard.json, which the Portfolio map job writes every 15 minutes, into the
// lists the sidebar's Need you dashboard shows.

export interface PortfolioChat {
  readonly id: string;
  readonly project: string;
  readonly projectName: string;
  readonly title: string;
  readonly next: string;
  /** The project's logo as an image data URI, or null when it has none. */
  readonly logo: string | null;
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
  /** Names this ticket, status and reason together, so a cleared flag returns when either changes. */
  readonly id: string;
  readonly project: string;
  readonly key: string;
  readonly url: string | null;
  readonly message: string;
  /** The Jira status the map recommends moving the ticket to, or null. */
  readonly move: string | null;
  /** The ticket's current Jira status. */
  readonly status: string | null;
}

export interface PortfolioPullRequest {
  readonly id: number;
  readonly repo: string;
  readonly title: string;
  readonly url: string | null;
  /** The ticket the title or branch names. */
  readonly key: string | null;
  readonly status: string | null;
  readonly updated: number | null;
}

export interface PortfolioDashboard {
  /** When the map job wrote the file, in epoch seconds. */
  readonly writtenAt: number;
  /** The project folder that takes requests for Portfolio Bar, or null when the file names none. */
  readonly inbox: string | null;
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

/** Ids Portfolio Bar saves cleared items under. */
export const pingClearId = (ping: PortfolioPing) => `ping:${ping.id}`;

// A map run already under way when an item is cleared can still write it once more.
const CLEAR_SETTLE_SECONDS = 120;

/**
 * The board without the items cleared here, given when each was cleared. Later files leave a
 * cleared item out by themselves, so one that comes back is new and shows again.
 */
export function withoutCleared(
  board: PortfolioDashboard,
  cleared: Readonly<Record<string, number>>,
): PortfolioDashboard {
  const stays = (id: string) => {
    const at = cleared[id];
    return at === undefined || board.writtenAt > at + CLEAR_SETTLE_SECONDS;
  };
  return {
    ...board,
    pings: board.pings.filter((ping) => stays(pingClearId(ping))),
    need: board.need.filter((chat) => stays(chat.id)),
    working: board.working.filter((chat) => stays(chat.id)),
    flags: board.flags.filter((flag) => stays(flag.id)),
  };
}

/** Open pull requests per ticket status, in the order the list first shows each status. */
export function pullRequestStatuses(
  pulls: ReadonlyArray<PortfolioPullRequest>,
): ReadonlyArray<{ readonly status: string | null; readonly count: number }> {
  const counts = new Map<string | null, number>();
  for (const pull of pulls) counts.set(pull.status, (counts.get(pull.status) ?? 0) + 1);
  return [...counts].map(([status, count]) => ({ status, count }));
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

/** The file's logos by key. Only inline images count, so a row can never load a remote address. */
function logoImages(value: unknown): ReadonlyMap<string, string> {
  if (typeof value !== "object" || value === null) return new Map();
  return new Map(
    Object.entries(value).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" && entry[1].startsWith("data:image/"),
    ),
  );
}

function chats(value: unknown, logos: ReadonlyMap<string, string>): PortfolioChat[] {
  return records(value)
    .filter((chat) => str(chat.title))
    .map((chat) => ({
      id: str(chat.id),
      project: str(chat.project),
      projectName: str(chat.name),
      title: text(chat.title),
      next: text(chat.next),
      logo: logos.get(str(chat.logo)) ?? null,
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
  const logos = logoImages(record.logos);
  return {
    writtenAt,
    inbox: link(record.inbox),
    pings: records(record.pings).map((ping) => ({
      id: str(ping.id),
      source: str(ping.source),
      from: str(ping.from),
      chat: str(ping.chat),
      ask: text(ping.ask),
      url: link(ping.url),
      received: seconds(ping.received),
    })),
    need: chats(record.need, logos),
    working: chats(record.working, logos),
    flags: records(record.flags)
      .filter((flag) => str(flag.key))
      .map((flag) => ({
        id: str(flag.id),
        project: str(flag.project),
        key: str(flag.key),
        url: link(flag.url),
        message: text(flag.msg),
        move: link(flag.move),
        status: link(flag.status),
      })),
    pullRequests: records(record.prs)
      .filter((pull) => typeof pull.id === "number")
      .map((pull) => ({
        id: pull.id as number,
        repo: str(pull.repo),
        title: pullRequestLabel(str(pull.title)),
        url: link(pull.url),
        key: link(pull.key),
        status: link(pull.status),
        updated: seconds(pull.updated),
      })),
  };
}
