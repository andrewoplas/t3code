// Fork-only: a "Need you" row at the foot of the sidebar that opens Portfolio Bar's own panel, in its
// wide mode, in a centered dialog. The page and its count are read from this machine through the
// local T3 server, so the row shows only where those files exist.
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useNavigate } from "@tanstack/react-router";
import { HandIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useEffect, useRef, useState } from "react";

import { useTheme } from "../../hooks/useTheme";
import { cn } from "../../lib/utils";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { buildThreadRouteParams } from "../../threadRoutes";
import { Badge } from "../ui/badge";
import { Dialog, DialogBackdrop, DialogPortal, DialogTrigger, DialogViewport } from "../ui/dialog";
import { stackedThreadToast, toastManager } from "../ui/toast";
import {
  hostPanelPage,
  parsePanelStore,
  parsePortfolioGlance,
  parsePortfolioTheme,
  PORTFOLIO_GLANCE_PATH,
  PORTFOLIO_PANEL_PATH,
  requestFromUrl,
  threadFromUrl,
  type PortfolioGlance,
} from "./portfolioGlance.logic";
import {
  askPortfolio,
  pause,
  readHostFile,
  sendRequest,
  type PortfolioInbox,
} from "./portfolioRequests";

const REFRESH_MS = 60_000;
const CHATS_MS = 30_000;
// A map run already under way when something is cleared can still write the old count once more.
const COUNT_SETTLE_SECONDS = 120;
const STORE_KEY = "t3code:fork:portfolio-panel";
const THEME_KEY = "pb-theme";

interface PanelMessage {
  readonly ready?: boolean;
  readonly height?: number;
  readonly need?: number;
  readonly open?: string;
  readonly close?: boolean;
  readonly theme?: string;
  readonly save?: readonly [string, string];
}

async function readGlance(environmentId: EnvironmentId): Promise<PortfolioGlance | null> {
  const contents = await readHostFile(environmentId, PORTFOLIO_GLANCE_PATH);
  return contents === null ? null : parsePortfolioGlance(contents);
}

async function readPanel(inbox: PortfolioInbox, dark: boolean): Promise<string | null> {
  const [html, theme] = await Promise.all([
    readHostFile(inbox.environmentId, PORTFOLIO_PANEL_PATH),
    readHostFile(inbox.environmentId, ".portfolio/theme.json", inbox.cwd),
  ]);
  if (html === null) return null;
  const store = parsePanelStore(localStorage.getItem(STORE_KEY));
  return hostPanelPage(html, {
    dark,
    store: { ...store, [THEME_KEY]: JSON.stringify(parsePortfolioTheme(theme)) },
  });
}

/** Waits for the map job to write newer files. Gives up quietly after two minutes. */
async function waitForNewer(environmentId: EnvironmentId, writtenAt: number) {
  for (let tries = 0; tries < 40; tries += 1) {
    await pause(3_000);
    const glance = await readGlance(environmentId);
    if (glance && glance.writtenAt > writtenAt) return glance;
  }
  return null;
}

export function SidebarPortfolio() {
  const gt = useGT();
  const environmentId = useAtomValue(localEnvironmentIdAtom) as EnvironmentId | null;
  const [glance, setGlance] = useState<PortfolioGlance | null>(null);
  // The panel's own count, which moves as soon as something is cleared in it.
  const [live, setLive] = useState<{ need: number; at: number } | null>(null);
  const [open, setOpen] = useState(false);
  const popup = useRef<HTMLDivElement>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls a file the Portfolio map job rewrites outside T3, which no store can observe
  useEffect(() => {
    if (environmentId === null) return;
    let cancelled = false;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void readGlance(environmentId).then((next) => {
        if (!cancelled) setGlance(next);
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

  if (!glance || environmentId === null) return null;
  const needCount =
    live && glance.writtenAt < live.at + COUNT_SETTLE_SECONDS ? live.need : glance.need;

  return (
    <div className="shrink-0 px-2 pb-1">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          render={
            <button
              type="button"
              className="mx-0.5 flex h-8 w-[calc(100%-0.25rem)] items-center gap-2 rounded-md px-2 text-left text-xs font-medium text-muted-foreground select-none hover:bg-accent/50 hover:text-foreground data-popup-open:bg-accent/50 data-popup-open:text-foreground"
            />
          }
        >
          <HandIcon
            aria-hidden
            className={cn("size-3.5 shrink-0", needCount > 0 && "text-destructive-foreground")}
          />
          <span className="min-w-0 flex-1 truncate">{gt`Need you`}</span>
          {needCount > 0 ? (
            <Badge size="sm" variant="error">
              {needCount}
            </Badge>
          ) : (
            <span className="font-normal tabular-nums">0</span>
          )}
        </DialogTrigger>
        <DialogPortal>
          <DialogBackdrop />
          <DialogViewport>
            <DialogPrimitive.Popup
              ref={popup}
              initialFocus={popup}
              aria-label={gt`Need you`}
              className="relative row-start-2 max-h-full min-h-0 w-full max-w-300 overflow-hidden outline-none transition-[scale,opacity] duration-200 data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0"
              style={{
                background: "light-dark(#f6f4f0, #141416)",
                borderRadius: 30,
                boxShadow: "0 30px 90px -20px rgb(0 0 0 / 60%)",
              }}
            >
              <PortfolioPanel
                inbox={{ environmentId, cwd: glance.inbox ?? "/" }}
                writtenAt={glance.writtenAt}
                onNeed={(need) => setLive({ need, at: Date.now() / 1000 })}
                onGlance={setGlance}
                onClose={() => setOpen(false)}
              />
            </DialogPrimitive.Popup>
          </DialogViewport>
        </DialogPortal>
      </Dialog>
    </div>
  );
}

/** Portfolio Bar's page in a frame that can run its script but not reach the app. */
function PortfolioPanel(props: {
  readonly inbox: PortfolioInbox;
  readonly writtenAt: number;
  readonly onNeed: (need: number) => void;
  readonly onGlance: (glance: PortfolioGlance) => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const frame = useRef<HTMLIFrameElement>(null);
  const [page, setPage] = useState<string | null>(null);
  const [height, setHeight] = useState(640);
  const { environmentId, cwd } = props.inbox;
  const dark = resolvedTheme === "dark";

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the panel page from disk when the dialog opens
  useEffect(() => {
    let cancelled = false;
    void readPanel({ environmentId, cwd }, dark).then((next) => {
      if (!cancelled) setPage(next);
    });
    return () => {
      cancelled = true;
    };
  }, [environmentId, cwd, dark]);

  const tell = (message: Record<string, unknown>) =>
    // The frame's origin is opaque, so no target origin can name it.
    frame.current?.contentWindow?.postMessage({ portfolioHost: message }, "*");
  const inbox = { environmentId, cwd };
  const loadChats = () =>
    void askPortfolio(inbox, { action: "chats" }, 25).then((chats) => tell({ chats }));

  const openUrl = (url: string) => {
    const thread = threadFromUrl(url);
    if (thread) {
      props.onClose();
      void navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(
          scopeThreadRef(thread.environmentId as EnvironmentId, thread.threadId as ThreadId),
        ),
      });
      return;
    }
    if (/^https?:\/\//.test(url)) {
      window.open(url, "_blank", "noreferrer");
      return;
    }
    const request = requestFromUrl(url);
    if (!request) return;
    if (request.action === "move") {
      void askPortfolio(inbox, request, 120).then((answer) => {
        const ok = (answer as { ok?: unknown } | null)?.ok === true;
        tell({ moved: [request.key, request.target, ok] });
      });
    } else if (request.action === "stop") {
      void askPortfolio(inbox, request, 30).then((live) => {
        if (live) tell({ live });
      });
    } else {
      void sendRequest(inbox, request).then((saved) => {
        if (saved !== null) return;
        toastManager.add(
          stackedThreadToast({
            type: "error",
            title: gt`Could not reach Portfolio Bar`,
            description: gt`Nothing was changed. Try again from the menu bar.`,
          }),
        );
      });
      if (request.action === "refresh") {
        void waitForNewer(environmentId, props.writtenAt).then(async (glance) => {
          if (glance) props.onGlance(glance);
          if (frame.current) setPage(await readPanel(inbox, dark));
        });
      }
    }
  };

  const receive = (message: PanelMessage) => {
    if (message.ready) {
      void askPortfolio(inbox, { action: "live" }, 20).then((live) => tell({ live }));
      loadChats();
    }
    if (typeof message.height === "number") setHeight(message.height);
    if (typeof message.need === "number") props.onNeed(message.need);
    if (message.close) props.onClose();
    if (message.theme) void sendRequest(inbox, { action: "theme", value: message.theme });
    if (message.save) {
      const store = parsePanelStore(localStorage.getItem(STORE_KEY));
      const [key, value] = message.save;
      localStorage.setItem(STORE_KEY, JSON.stringify({ ...store, [key]: value }));
    }
    if (typeof message.open === "string") openUrl(message.open);
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the framed page talks by postMessage, and its chats change outside T3's stores
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const message = (event.data as { portfolioPanel?: PanelMessage } | null)?.portfolioPanel;
      if (message) receive(message);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the open panel's chats current, as the menu bar app does
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void askPortfolio({ environmentId, cwd }, { action: "chats" }, 25).then((chats) =>
        frame.current?.contentWindow?.postMessage({ portfolioHost: { chats } }, "*"),
      );
    }, CHATS_MS);
    return () => window.clearInterval(timer);
  }, [environmentId, cwd]);

  return (
    <div style={{ height: `min(${height}px, calc(100dvh - 4rem))` }}>
      {page === null ? null : (
        <iframe
          ref={frame}
          srcDoc={page}
          title={gt`Need you`}
          // Never allow-same-origin: the opaque origin keeps the page out of the app's session.
          sandbox="allow-scripts"
          className="block size-full border-0"
        />
      )}
    </div>
  );
}
