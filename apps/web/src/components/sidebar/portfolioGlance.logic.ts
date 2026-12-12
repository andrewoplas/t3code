// Fork-only. Reads what the Portfolio map job writes every 15 minutes, and carries messages between
// the sidebar and Portfolio Bar's own panel page, which the Need you dialog shows in a frame.

export interface PortfolioGlance {
  readonly need: number;
  /** When the map job wrote the file, in epoch seconds. */
  readonly writtenAt: number;
  /** The project folder that takes requests for Portfolio Bar, or null when the file names none. */
  readonly inbox: string | null;
}

export const PORTFOLIO_GLANCE_PATH = "~/Documents/Knowledge/Portfolio/glance.json";
/** The menu bar panel's own page: self-contained, with its data inlined. */
export const PORTFOLIO_PANEL_PATH = "~/Documents/Knowledge/Portfolio/glance.html";

function record(contents: string): Record<string, unknown> | null {
  try {
    const data: unknown = JSON.parse(contents);
    return typeof data === "object" && data !== null ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function parsePortfolioGlance(contents: string): PortfolioGlance | null {
  const data = record(contents);
  if (typeof data?.need !== "number" || typeof data.now !== "number") return null;
  return {
    need: data.need,
    writtenAt: data.now,
    inbox: typeof data.inbox === "string" && data.inbox ? data.inbox : null,
  };
}

/** The theme Portfolio Bar uses, from its theme.json. */
export function parsePortfolioTheme(contents: string | null): "xmas" | "default" {
  return contents !== null && record(contents)?.theme === "xmas" ? "xmas" : "default";
}

/** The panel's saved values, which stand in for the localStorage its sandboxed frame can't use. */
export function parsePanelStore(contents: string | null): Record<string, string> {
  const data = contents === null ? null : record(contents);
  if (!data) return {};
  return Object.fromEntries(
    Object.entries(data).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

/** The panel page with the host settings its wide mode reads before anything else runs. */
export function hostPanelPage(
  html: string,
  host: { readonly dark: boolean; readonly store: Readonly<Record<string, string>> },
): string {
  const settings = JSON.stringify(host).replaceAll("<", "\\u003c");
  const head = /<head[^>]*>/i.exec(html);
  const at = head ? head.index + head[0].length : 0;
  return `${html.slice(0, at)}<script>window.PORTFOLIO_HOST=${settings}</script>${html.slice(at)}`;
}

export type PortfolioRequest = Readonly<Record<string, string>> & { readonly action: string };

const ACTION_FIELDS: Readonly<Record<string, ReadonlyArray<string>>> = {
  move: ["key", "project", "target"],
  stop: ["pid"],
  dismiss: ["chat"],
  refresh: [],
  map: [],
};

/** The request a panel link such as `portfolio://move?key=…` asks for, or null for other links. */
export function requestFromUrl(url: string): PortfolioRequest | null {
  const match = /^portfolio:\/\/([a-z]+)(?:\?(.*))?$/.exec(url);
  const action = match?.[1];
  const fields = action && Object.hasOwn(ACTION_FIELDS, action) ? ACTION_FIELDS[action] : undefined;
  if (!action || !fields) return null;
  const query = new URLSearchParams(match[2] ?? "");
  const values = fields.map(
    (field) => [field === "chat" ? "id" : field, query.get(field)] as const,
  );
  if (values.some(([, value]) => !value)) return null;
  return { action, ...(Object.fromEntries(values) as Record<string, string>) };
}

/** The thread a `t3code://threads/<environment>/<thread>` link opens, or null. */
export function threadFromUrl(
  url: string,
): { readonly environmentId: string; readonly threadId: string } | null {
  const match = /^t3code:\/\/threads\/([^/?#]+)\/([^/?#]+)/.exec(url);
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
