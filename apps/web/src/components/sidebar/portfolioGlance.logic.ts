// Fork-only. Reads Portfolio Bar's glance.json (written every 15 minutes by the Portfolio map
// job) into the groups the sidebar's Need you list shows.

export type PortfolioItemKind = "person" | "chat" | "outOfSync";

export interface PortfolioItem {
  readonly id: string;
  readonly kind: PortfolioItemKind;
  /** Where a ping came from, such as gmail or telegram; null for other kinds. */
  readonly source: string | null;
  readonly title: string;
  readonly body: string;
  readonly url: string | null;
  /** A T3 thread the item opens in place, or null to open the url outside. */
  readonly thread: { readonly environmentId: string; readonly threadId: string } | null;
}

export interface PortfolioGlance {
  readonly needCount: number;
  /** When the map job wrote the file, in epoch seconds, or null. */
  readonly writtenAt: number | null;
  readonly items: ReadonlyArray<PortfolioItem>;
}

export const PORTFOLIO_GLANCE_PATH = "~/Documents/Knowledge/Portfolio/glance.json";
/** The menu bar panel's own page: self-contained, with its data inlined. */
export const PORTFOLIO_PANEL_PATH = "~/Documents/Knowledge/Portfolio/glance.html";

// Runs first inside the frame. The page talks to Portfolio Bar through `webkit.messageHandlers`
// and `portfolio://` navigations; here both become messages to the sidebar. Controls that only
// the menu bar app can serve are hidden.
const PANEL_BRIDGE = `<script>(()=>{const post=m=>parent.postMessage({portfolioPanel:m},"*");
window.webkit={messageHandlers:{portfolio:{postMessage:post}}};
Object.defineProperty(window,"__t3open",{set:v=>post({open:String(v)})});
addEventListener("click",e=>{const a=e.target instanceof Element?e.target.closest("a[href]"):null;
if(!a)return;e.preventDefault();post({open:a.getAttribute("href")});},true);})();</script>
<style>#refresh,#usageBtn,footer a[href^="portfolio://"]{display:none!important}</style>`;

/** The panel page, ready for a sandboxed frame. */
export function framePortfolioPanel(html: string): string {
  const page = html.replaceAll("location.href = ", "window.__t3open = ");
  const head = /<head[^>]*>/i.exec(page);
  if (!head) return PANEL_BRIDGE + page;
  const at = head.index + head[0].length;
  return page.slice(0, at) + PANEL_BRIDGE + page.slice(at);
}

const KIND_ORDER: Record<PortfolioItemKind, number> = { person: 0, chat: 1, outOfSync: 2 };

/** Plain one-line text: markdown links keep their label, and code and emphasis marks go. */
export function plainText(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The thread a `t3code://threads/<environment>/<thread>` link opens, or null. */
export function threadFromUrl(url: string | null): PortfolioItem["thread"] {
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

const str = (value: unknown) => (typeof value === "string" ? value : "");

/** The glance file's contents, or null when it is not the shape the map job writes. */
export function parsePortfolioGlance(contents: string): PortfolioGlance | null {
  let data: unknown;
  try {
    data = JSON.parse(contents);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const record = data as Record<string, unknown>;
  if (!Array.isArray(record.alerts)) return null;

  const items: PortfolioItem[] = [];
  for (const raw of record.alerts as unknown[]) {
    if (typeof raw !== "object" || raw === null) continue;
    const alert = raw as Record<string, unknown>;
    const id = str(alert.id);
    const [prefix, source] = id.split(":");
    const kind: PortfolioItemKind | null =
      prefix === "ping"
        ? "person"
        : prefix === "chat"
          ? "chat"
          : prefix === "flag"
            ? "outOfSync"
            : null;
    if (!kind || !str(alert.title)) continue;
    const url = str(alert.url) || null;
    items.push({
      id,
      kind,
      source: kind === "person" ? (source ?? null) : null,
      title: plainText(str(alert.title)),
      body: plainText(str(alert.body)),
      url,
      thread: kind === "chat" ? threadFromUrl(url) : null,
    });
  }
  items.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  return {
    needCount: typeof record.need === "number" ? record.need : items.length,
    writtenAt: typeof record.now === "number" ? record.now : null,
    items,
  };
}
