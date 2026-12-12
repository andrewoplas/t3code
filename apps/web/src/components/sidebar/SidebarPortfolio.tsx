// Fork-only: a "Need you" row at the foot of the sidebar that opens a centered dashboard of what the
// Portfolio map tracks. Its data file is read from this machine through the local T3 server, so
// the row shows only where that file exists.
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useAtomValue } from "@effect/atom-react";
import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { CheckIcon, HandIcon, XIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { projectEnvironment } from "../../state/projects";
import { buildThreadRouteParams } from "../../threadRoutes";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogPortal,
  DialogTrigger,
  DialogViewport,
} from "../ui/dialog";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { PortfolioRobot, type PortfolioMood } from "./PortfolioRobot";
import {
  parsePortfolioDashboard,
  pingClearId,
  PORTFOLIO_DASHBOARD_PATH,
  pullRequestStatuses,
  shortAge,
  threadFromUrl,
  withoutCleared,
  type PortfolioChat,
  type PortfolioDashboard,
  type PortfolioFlag,
  type PortfolioPing,
} from "./portfolioGlance.logic";
import { PORTFOLIO_APP_MARKS, PORTFOLIO_GLYPHS } from "./portfolioGlyphs";
import { requestClear, requestMove, type PortfolioInbox } from "./portfolioRequests";

const REFRESH_MS = 60_000;
// The map job writes every 15 minutes, so a file this old means the job has stopped.
const STALE_SECONDS = 45 * 60;

// The dashboard wears Portfolio Bar's warm palette rather than the app theme's. light-dark() follows
// the color-scheme the app sets for its light and dark modes.
const PALETTE = {
  "--pf-bg": "light-dark(#f6f4f0, #141416)",
  "--pf-card": "light-dark(#ffffff, #1f1f23)",
  "--pf-line": "light-dark(#efebe5, #2a2a2f)",
  "--pf-shadow": "light-dark(rgb(60 45 30 / 14%), rgb(0 0 0 / 65%))",
  "--pf-red": "light-dark(#ff5a4d, #ff7265)",
  "--pf-orange": "light-dark(#f59a1b, #ffb648)",
  "--pf-purple": "light-dark(#7b5cff, #a590ff)",
  "--pf-blue": "light-dark(#2e8bff, #62acff)",
  "--pf-green": "light-dark(#12b27a, #3fd79a)",
  "--pf-teal": "light-dark(#10afc2, #3fd0de)",
} as CSSProperties;

const ROUNDED = { fontFamily: 'ui-rounded, "SF Pro Rounded", var(--font-sans)' };
const CARD: CSSProperties = {
  background: "var(--pf-card)",
  borderRadius: 20,
  boxShadow: "0 10px 30px -14px var(--pf-shadow)",
};
type Accent = "red" | "orange" | "purple" | "blue" | "green" | "teal";
const accent = (name: Accent) => `var(--pf-${name})`;
const tint = (color: string, percent = 14) =>
  `color-mix(in srgb, ${color} ${percent}%, transparent)`;

const heroStyle = (color: string): CSSProperties => ({
  ...CARD,
  background: `radial-gradient(120% 160% at 0% 0%, color-mix(in srgb, ${color} 18%, var(--pf-card)), var(--pf-card) 55%)`,
});

const SENDER_ACCENTS: ReadonlyArray<Accent> = ["purple", "blue", "teal", "orange", "green"];

function senderAccent(name: string): Accent {
  let sum = 0;
  for (const char of name) sum += char.charCodeAt(0);
  return SENDER_ACCENTS[sum % SENDER_ACCENTS.length]!;
}

/** The color of a Jira status, matching Portfolio Bar. */
function statusColor(status: string | null): string {
  if (status && /qa|test/i.test(status)) return accent("orange");
  if (status && /review/i.test(status)) return accent("purple");
  if (status && /progress/i.test(status)) return accent("blue");
  if (status && /done|merged/i.test(status)) return accent("green");
  return "var(--color-muted-foreground)";
}

async function readDashboard(environmentId: string): Promise<PortfolioDashboard | null> {
  const result = await executeAtomQuery(
    appAtomRegistry,
    projectEnvironment.readFile({
      environmentId: environmentId as EnvironmentId,
      input: { cwd: "/", relativePath: PORTFOLIO_DASHBOARD_PATH, allowMissing: true },
    }),
    { label: "Read Portfolio dashboard", reportFailure: false, refresh: true },
  );
  if (result._tag === "Failure" || result.value.exists === false || result.value.truncated) {
    return null;
  }
  return parsePortfolioDashboard(result.value.contents);
}

export function SidebarPortfolio() {
  const gt = useGT();
  const navigate = useNavigate();
  const environmentId = useAtomValue(localEnvironmentIdAtom);
  // The read time comes with the file, since render may not read the clock.
  const [read, setRead] = useState<{ board: PortfolioDashboard; at: number } | null>(null);
  const [open, setOpen] = useState(false);
  const [cleared, setCleared] = useState<Readonly<Record<string, number>>>({});
  const [moving, setMoving] = useState<ReadonlyArray<string>>([]);
  const popup = useRef<HTMLDivElement>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls a file the Portfolio map job rewrites outside T3, which no store can observe
  useEffect(() => {
    if (environmentId === null) return;
    let cancelled = false;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void readDashboard(environmentId).then((board) => {
        if (!cancelled) setRead(board ? { board, at: Date.now() / 1000 } : null);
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

  if (!read || environmentId === null) return null;
  const board = withoutCleared(read.board, cleared);
  const needCount = board.need.length + board.pings.length;
  const inbox: PortfolioInbox | null = board.inbox
    ? { environmentId: environmentId as EnvironmentId, cwd: board.inbox }
    : null;

  const hide = (id: string) => setCleared((all) => ({ ...all, [id]: Date.now() / 1000 }));
  const actions: PortfolioActions | null = inbox && {
    moving,
    clear: (id) => {
      hide(id);
      void requestClear(inbox, id).then((saved) => {
        if (saved) return;
        setCleared((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== id)));
        toastManager.add(
          stackedThreadToast({
            type: "error",
            title: gt`Could not clear this item`,
            description: gt`The request could not be saved for Portfolio Bar.`,
          }),
        );
      });
    },
    move: (flag, target) => {
      setMoving((ids) => [...ids, flag.id]);
      void requestMove(inbox, flag, target).then((moved) => {
        setMoving((ids) => ids.filter((id) => id !== flag.id));
        if (moved) return hide(flag.id);
        toastManager.add(
          stackedThreadToast({
            type: "error",
            title: gt`Could not move ${{ ticket: flag.key }} to ${{ status: target }}`,
            description: gt`Open the ticket to check its status, and that Portfolio Bar is running.`,
          }),
        );
      });
    },
  };

  const openLink = (url: string | null) => {
    if (!url) return;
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
              initialFocus={popup}
              ref={popup}
              className="relative row-start-2 flex max-h-full min-h-0 w-full max-w-240 flex-col overflow-hidden text-foreground outline-none transition-[scale,opacity] duration-200 data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0"
              style={{
                ...PALETTE,
                background: "var(--pf-bg)",
                borderRadius: 28,
                boxShadow: "0 30px 90px -20px rgb(0 0 0 / 55%)",
              }}
            >
              <Dashboard board={board} readAt={read.at} onOpen={openLink} actions={actions} />
            </DialogPrimitive.Popup>
          </DialogViewport>
        </DialogPortal>
      </Dialog>
    </div>
  );
}

interface PortfolioActions {
  /** Flags whose ticket is being moved now. */
  readonly moving: ReadonlyArray<string>;
  readonly clear: (id: string) => void;
  readonly move: (flag: PortfolioFlag, target: string) => void;
}

function Dashboard({
  board,
  readAt,
  onOpen,
  actions,
}: {
  readonly actions: PortfolioActions | null;
  readonly board: PortfolioDashboard;
  readonly readAt: number;
  readonly onOpen: (url: string | null) => void;
}) {
  const gt = useGT();
  const now = board.writtenAt;
  const needCount = board.need.length + board.pings.length;
  const age = readAt - board.writtenAt;
  const syncedMinutes = Math.max(0, Math.round(age / 60));
  const statuses = pullRequestStatuses(board.pullRequests);
  const mood: PortfolioMood =
    age > STALE_SECONDS
      ? "stale"
      : needCount > 0
        ? "needed"
        : board.flags.length > 0
          ? "flags"
          : "clear";

  return (
    <div className="flex min-h-0 flex-col gap-3.5 p-4">
      <header
        className="flex shrink-0 items-center gap-4 px-4 py-3.5 max-md:items-start"
        style={heroStyle(accent(mood === "clear" ? "green" : "red"))}
      >
        <PortfolioRobot mood={mood} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          <div className="min-w-0">
            <DialogPrimitive.Title
              className="text-3xl leading-tight font-extrabold tracking-tight"
              style={ROUNDED}
            >
              {needCount > 0 ? (
                <>
                  <span className="tabular-nums" style={{ color: accent("red") }}>
                    {needCount}
                  </span>{" "}
                  {needCount === 1 ? gt`thing needs you` : gt`things need you`}
                </>
              ) : (
                gt`You're all clear`
              )}
            </DialogPrimitive.Title>
            <p className="mt-1 text-sm text-muted-foreground">
              {needCount > 0
                ? gt`${{ people: board.pings.length }} from people · ${{ chats: board.need.length }} chats` +
                  " · "
                : null}
              {syncedMinutes === 0
                ? gt`Synced just now`
                : gt`Synced ${{ minutes: syncedMinutes }}m ago`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Pill accent="orange" glyph="flags" count={board.flags.length}>
              {gt`Out of sync`}
            </Pill>
            <Pill accent="purple" glyph="pulls" count={board.pullRequests.length}>
              {gt`Open PRs`}
            </Pill>
            <Pill accent="blue" glyph="working" count={board.working.length}>
              {gt`Working`}
            </Pill>
          </div>
        </div>
        <DialogClose
          aria-label={gt({ context: "button, closes the dialog" })`Close`}
          render={<Button size="icon" variant="ghost" />}
        >
          <XIcon />
        </DialogClose>
      </header>

      <div className="-mx-4 -mb-4 grid min-h-0 items-start gap-3.5 overflow-y-auto px-4 pb-4 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-3.5">
          <Card accent="red" glyph="need" title={gt`Need you`} count={needCount}>
            {needCount === 0 ? <Empty>{gt`Nothing needs you`}</Empty> : null}
            {board.pings.length > 0 ? (
              <Rows label={gt`From people`}>
                {board.pings.map((ping) => (
                  <Row
                    key={ping.id}
                    lead={<SenderTile ping={ping} />}
                    title={ping.ask}
                    detail={`${ping.from} · ${ping.chat}`}
                    age={shortAge(now, ping.received)}
                    onClick={() => onOpen(ping.url)}
                    onClear={actions && (() => actions.clear(pingClearId(ping)))}
                  />
                ))}
              </Rows>
            ) : null}
            {board.need.length > 0 ? (
              <Rows label={gt`Chats`}>
                {board.need.map((chat) => (
                  <ChatRow key={chat.id} chat={chat} now={now} onOpen={onOpen} actions={actions} />
                ))}
              </Rows>
            ) : null}
          </Card>
          <Card accent="blue" glyph="working" title={gt`Working`} count={board.working.length}>
            {board.working.length === 0 ? <Empty>{gt`No agents running`}</Empty> : null}
            <Rows>
              {board.working.map((chat) => (
                <ChatRow key={chat.id} chat={chat} now={now} onOpen={onOpen} actions={actions} />
              ))}
            </Rows>
          </Card>
        </div>

        <div className="grid min-w-0 gap-3.5">
          <Card
            accent="purple"
            glyph="pulls"
            title={gt`Pull requests`}
            count={board.pullRequests.length}
          >
            {board.pullRequests.length === 0 ? (
              <Empty>{gt`No open pull requests`}</Empty>
            ) : (
              <>
                <div aria-hidden className="mx-2.5 mt-1 flex h-2 gap-1">
                  {statuses.map(({ status, count }) => (
                    <span
                      key={status ?? ""}
                      className="rounded-full"
                      style={{ flexGrow: count, background: statusColor(status) }}
                    />
                  ))}
                </div>
                <ul className="flex flex-wrap gap-x-3 gap-y-1 px-2.5 pt-2 pb-1.5 text-2xs font-semibold text-muted-foreground">
                  {statuses.map(({ status, count }) => (
                    <li key={status ?? ""} className="flex items-center gap-1.5">
                      <span
                        aria-hidden
                        className="size-2 rounded-sm"
                        style={{ background: statusColor(status) }}
                      />
                      {count} {status ?? gt`No ticket`}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Rows>
              {board.pullRequests.map((pull) => (
                <Row
                  key={`${pull.repo}:${pull.id}`}
                  lead={<GlyphTile glyph="pulls" color={statusColor(pull.status)} />}
                  title={pull.title}
                  detail={`#${pull.id} · ${pull.key ?? gt`No ticket`}`}
                  status={pull.status}
                  age={shortAge(now, pull.updated)}
                  onClick={() => onOpen(pull.url)}
                />
              ))}
            </Rows>
          </Card>

          <Card accent="orange" glyph="flags" title={gt`Out of sync`} count={board.flags.length}>
            {board.flags.length === 0 ? <Empty>{gt`Tickets match their PRs`}</Empty> : null}
            <Rows>
              {board.flags.map((flag) => (
                <Row
                  key={flag.key}
                  lead={<GlyphTile glyph="flags" color={accent("orange")} />}
                  title={flag.key}
                  detail={flag.message}
                  chip={flag.status}
                  onClick={() => onOpen(flag.url)}
                  action={
                    actions && flag.move ? (
                      <MoveButton flag={flag} target={flag.move} actions={actions} />
                    ) : null
                  }
                  onClear={actions && (() => actions.clear(flag.id))}
                />
              ))}
            </Rows>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Glyph(props: {
  readonly name: keyof typeof PORTFOLIO_GLYPHS;
  readonly className?: string;
}) {
  const glyph = PORTFOLIO_GLYPHS[props.name];
  return (
    <svg
      aria-hidden
      viewBox="0 0 256 256"
      fill="currentColor"
      className={cn("size-4 shrink-0", props.className)}
    >
      <path d={glyph.soft} opacity={0.2} />
      <path d={glyph.line} />
    </svg>
  );
}

function Pill(props: {
  readonly accent: Accent;
  readonly glyph: keyof typeof PORTFOLIO_GLYPHS;
  readonly count: number;
  readonly children: ReactNode;
}) {
  const color = accent(props.accent);
  return (
    <span
      className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold whitespace-nowrap"
      style={{ ...ROUNDED, color, background: tint(color, 13) }}
    >
      <Glyph name={props.glyph} />
      <span className="text-lg text-foreground tabular-nums">{props.count}</span>
      {props.children}
    </span>
  );
}

function Card(props: {
  readonly accent: Accent;
  readonly glyph: keyof typeof PORTFOLIO_GLYPHS;
  readonly title: string;
  readonly count: number;
  readonly children: ReactNode;
}) {
  return (
    <section className="min-w-0 p-1.5" style={CARD}>
      <h3
        className="flex items-center gap-2 px-2.5 pt-2.5 pb-1.5 text-sm font-bold"
        style={ROUNDED}
      >
        <span style={{ color: accent(props.accent) }}>
          <Glyph name={props.glyph} />
        </span>
        {props.title}
        <span className="font-semibold text-muted-foreground tabular-nums">{props.count}</span>
      </h3>
      {props.children}
    </section>
  );
}

function Rows(props: { readonly label?: string; readonly children: ReactNode }) {
  return (
    <>
      {props.label ? (
        <h4
          className="px-2.5 pt-2 pb-1 text-2xs font-bold tracking-wider text-muted-foreground uppercase"
          style={ROUNDED}
        >
          {props.label}
        </h4>
      ) : null}
      <ul>{props.children}</ul>
    </>
  );
}

function MoveButton(props: {
  readonly flag: PortfolioFlag;
  readonly target: string;
  readonly actions: PortfolioActions;
}) {
  const gt = useGT();
  const moving = props.actions.moving.includes(props.flag.id);
  return (
    <Button
      size="xs-pill"
      variant="outline"
      disabled={moving}
      onClick={() => props.actions.move(props.flag, props.target)}
    >
      {moving ? gt`Moving…` : gt`Move to ${{ status: props.target }}`}
    </Button>
  );
}

function ChatRow({
  chat,
  now,
  onOpen,
  actions,
}: {
  readonly actions: PortfolioActions | null;
  readonly chat: PortfolioChat;
  readonly now: number;
  readonly onOpen: (url: string | null) => void;
}) {
  return (
    <Row
      lead={
        chat.logo ? (
          <span className={TILE} style={APP_TILE}>
            <img src={chat.logo} alt={chat.projectName} className="size-full object-contain" />
          </span>
        ) : (
          <GlyphTile glyph="chat" color={accent("purple")} />
        )
      }
      title={chat.title}
      detail={chat.next || chat.projectName}
      age={shortAge(now, chat.updated)}
      onClick={() => onOpen(chat.url)}
      onClear={actions && (() => actions.clear(chat.id))}
    />
  );
}

function Row(props: {
  readonly lead: ReactNode;
  readonly title: string;
  readonly detail: string;
  /** A status beside the title, or at the end of the detail line. */
  readonly chip?: string | null;
  readonly status?: string | null;
  readonly age?: string;
  readonly onClick: () => void;
  readonly action?: ReactNode;
  /** Adds the check that clears this row. */
  readonly onClear?: (() => void) | null;
}) {
  const gt = useGT();
  return (
    <li className="group/row relative flex items-center rounded-xl hover:bg-foreground/5">
      <span
        aria-hidden
        className="absolute top-0 right-2.5 left-14 h-px group-first/row:hidden"
        style={{ background: "var(--pf-line)" }}
      />
      <button
        type="button"
        onClick={props.onClick}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 py-2 text-left outline-none focus-visible:bg-foreground/5"
      >
        {props.lead}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-sm font-semibold">{props.title}</span>
            {props.chip ? (
              <span
                className="shrink-0 rounded-full px-1.5 text-2xs font-bold"
                style={{
                  color: statusColor(props.chip),
                  background: tint(statusColor(props.chip)),
                }}
              >
                {props.chip}
              </span>
            ) : null}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {props.detail}
            {props.status ? (
              <>
                {" · "}
                <span className="font-bold" style={{ color: statusColor(props.status) }}>
                  {props.status}
                </span>
              </>
            ) : null}
          </span>
        </span>
        {props.age ? (
          <span
            className="shrink-0 text-2xs font-semibold text-muted-foreground/80 tabular-nums"
            style={ROUNDED}
          >
            {props.age}
          </span>
        ) : null}
      </button>
      {props.action || props.onClear ? (
        <div className="flex shrink-0 items-center gap-1 pr-2">
          {props.action}
          {props.onClear ? (
            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant="ghost-muted"
                  aria-label={gt`Mark ${{ item: props.title }} as done`}
                  onClick={props.onClear}
                />
              }
              label={gt`Mark as done`}
            >
              <CheckIcon />
            </SharedTooltipTrigger>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

const TILE = "relative flex size-8.5 shrink-0 items-center justify-center rounded-xl";
// App marks and project logos are drawn for white, so their tile stays white in dark mode.
const APP_TILE = { background: "white", boxShadow: "0 0 0 1px var(--pf-line)" };

function GlyphTile(props: {
  readonly glyph: keyof typeof PORTFOLIO_GLYPHS;
  readonly color: string;
}) {
  return (
    <span
      aria-hidden
      className={TILE}
      style={{ color: props.color, background: tint(props.color) }}
    >
      <Glyph name={props.glyph} />
    </span>
  );
}

function SenderTile({ ping }: { readonly ping: PortfolioPing }) {
  const mark = PORTFOLIO_APP_MARKS[ping.source === "email" ? "email" : "telegram"];
  return (
    <span aria-hidden className={TILE} style={APP_TILE}>
      <svg viewBox="0 0 24 24" className="size-5">
        <path d={mark.path} fill={mark.color} />
      </svg>
      <span
        className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full text-3xs font-extrabold text-white"
        style={{
          ...ROUNDED,
          background: accent(senderAccent(ping.from)),
          boxShadow: "0 0 0 2px var(--pf-card)",
        }}
      >
        {ping.from.slice(0, 1).toUpperCase()}
      </span>
    </span>
  );
}

function Empty({ children }: { readonly children: ReactNode }) {
  return <p className="px-2.5 pt-1 pb-2.5 text-xs text-muted-foreground">{children}</p>;
}
