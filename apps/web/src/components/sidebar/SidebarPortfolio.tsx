// Fork-only: a "Need you" pill at the foot of the sidebar that opens Portfolio Bar's own panel in
// a popup. Both files are read from this machine through the local T3 server, so the pill shows
// only where they exist.
import { useAtomValue } from "@effect/atom-react";
import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { HandIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "../../lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { projectEnvironment } from "../../state/projects";
import { buildThreadRouteParams } from "../../threadRoutes";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import {
  framePortfolioPanel,
  parsePortfolioGlance,
  PORTFOLIO_GLANCE_PATH,
  PORTFOLIO_PANEL_PATH,
  threadFromUrl,
} from "./portfolioGlance.logic";

const REFRESH_MS = 60_000;
const PANEL_MIN_HEIGHT = 200;
const PANEL_MAX_HEIGHT = 760;

async function readHostFile(environmentId: string, path: string): Promise<string | null> {
  const result = await executeAtomQuery(
    appAtomRegistry,
    projectEnvironment.readFile({
      environmentId: environmentId as EnvironmentId,
      input: { cwd: "/", relativePath: path, allowMissing: true },
    }),
    { label: "Read Portfolio file", reportFailure: false, refresh: true },
  );
  if (result._tag === "Failure" || result.value.exists === false || result.value.truncated) {
    return null;
  }
  return result.value.contents;
}

/** Calls `load` now, every minute, and when the window regains focus, until unmounted. */
function pollWhileVisible(load: () => void): () => void {
  const refresh = () => {
    if (document.visibilityState !== "hidden") load();
  };
  refresh();
  const timer = window.setInterval(refresh, REFRESH_MS);
  window.addEventListener("focus", refresh);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", refresh);
  };
}

export function SidebarPortfolio() {
  const gt = useGT();
  const navigate = useNavigate();
  const environmentId = useAtomValue(localEnvironmentIdAtom);
  const [needCount, setNeedCount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls a file the Portfolio map job rewrites outside T3, which no store can observe
  useEffect(() => {
    if (environmentId === null) return;
    let cancelled = false;
    const stop = pollWhileVisible(() => {
      void readHostFile(environmentId, PORTFOLIO_GLANCE_PATH).then((contents) => {
        if (cancelled) return;
        setNeedCount(
          contents === null ? null : (parsePortfolioGlance(contents)?.needCount ?? null),
        );
      });
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [environmentId]);

  if (environmentId === null || needCount === null) return null;

  const openLink = (url: string) => {
    const thread = threadFromUrl(url);
    if (thread) {
      setOpen(false);
      void navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(
          scopeThreadRef(thread.environmentId as EnvironmentId, thread.threadId as ThreadId),
        ),
      });
    } else if (/^https?:\/\//.test(url)) {
      window.open(url, "_blank", "noreferrer");
    }
  };

  return (
    <div className="shrink-0 px-(--sidebar-row-content-inset) pt-1 pb-1.5">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              className={cn(
                "flex h-8 w-full items-center gap-2 rounded-full px-3 text-xs font-medium transition-colors select-none",
                needCount > 0
                  ? "bg-destructive/80 text-white hover:bg-destructive"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            />
          }
        >
          <HandIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate text-left">
            {needCount > 0 ? gt`Need you` : gt`Nothing needs you`}
          </span>
          {needCount > 0 ? <span className="tabular-nums">{needCount}</span> : null}
        </PopoverTrigger>
        <PopoverPopup side="right" align="end" sideOffset={12} padding="none">
          <PortfolioPanel environmentId={environmentId} onOpenLink={openLink} />
        </PopoverPopup>
      </Popover>
    </div>
  );
}

/** Portfolio Bar's panel page in a frame that can run its script but not reach the app. */
function PortfolioPanel({
  environmentId,
  onOpenLink,
}: {
  readonly environmentId: string;
  readonly onOpenLink: (url: string) => void;
}) {
  const gt = useGT();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [height, setHeight] = useState(560);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- loads the panel page from disk into a blob URL, which must be revoked when replaced or closed
  useEffect(() => {
    let cancelled = false;
    let shownHtml: string | null = null;
    let shownUrl: string | null = null;
    const stop = pollWhileVisible(() => {
      void readHostFile(environmentId, PORTFOLIO_PANEL_PATH).then((html) => {
        // The same page again would only reset the tab being looked at.
        if (cancelled || html === null || html === shownHtml) return;
        const previous = shownUrl;
        shownHtml = html;
        shownUrl = URL.createObjectURL(
          new Blob([framePortfolioPanel(html)], { type: "text/html" }),
        );
        setSrc(shownUrl);
        if (previous) URL.revokeObjectURL(previous);
      });
    });
    return () => {
      cancelled = true;
      stop();
      if (shownUrl) URL.revokeObjectURL(shownUrl);
    };
  }, [environmentId]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the framed page reports its height and clicked links by postMessage
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const message = (event.data as { portfolioPanel?: { height?: unknown; open?: unknown } })
        ?.portfolioPanel;
      if (!message) return;
      if (typeof message.height === "number") {
        setHeight(Math.min(Math.max(message.height, PANEL_MIN_HEIGHT), PANEL_MAX_HEIGHT));
      }
      if (typeof message.open === "string") onOpenLink(message.open);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onOpenLink]);

  return src === null ? (
    <div className="flex h-40 w-100 items-center justify-center text-xs text-muted-foreground">
      {gt`Loading…`}
    </div>
  ) : (
    <iframe
      ref={frameRef}
      src={src}
      title={gt`Portfolio`}
      // Never allow-same-origin: the opaque origin keeps the page out of the app's session.
      sandbox="allow-scripts"
      className="block w-100 max-w-full border-0"
      style={{ height: `min(${height}px, calc(100vh - 2rem))` }}
    />
  );
}
