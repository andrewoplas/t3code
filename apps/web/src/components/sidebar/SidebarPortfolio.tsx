// Fork-only: a "Need you" row at the foot of the sidebar that opens a dashboard of what the
// Portfolio map tracks. Its data file is read from this machine through the local T3 server, so
// the row shows only where that file exists.
import { useAtomValue } from "@effect/atom-react";
import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { HandIcon, MailIcon, MessagesSquareIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { projectEnvironment } from "../../state/projects";
import { buildThreadRouteParams } from "../../threadRoutes";
import { Badge } from "../ui/badge";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import {
  parsePortfolioDashboard,
  PORTFOLIO_DASHBOARD_PATH,
  shortAge,
  threadFromUrl,
  type PortfolioChat,
  type PortfolioDashboard,
} from "./portfolioGlance.logic";

const REFRESH_MS = 60_000;
const NEED_LIMIT = 6;
const SIDE_LIMIT = 3;

const TONES = {
  need: "border-destructive/30 bg-destructive/8 text-destructive-foreground",
  flags: "border-warning/30 bg-warning/8 text-warning-foreground",
  pulls: "border-info/30 bg-info/8 text-info-foreground",
  working: "border-success/30 bg-success/8 text-success-foreground",
} as const;

const PROJECT_TONES = [
  "bg-info/20 text-info-foreground",
  "bg-success/20 text-success-foreground",
  "bg-warning/20 text-warning-foreground",
  "bg-primary/20 text-primary",
] as const;

function projectTone(project: string): string {
  let sum = 0;
  for (const char of project) sum += char.charCodeAt(0);
  return PROJECT_TONES[sum % PROJECT_TONES.length]!;
}

const initials = (name: string) =>
  name
    .split(/[\s-]+/)
    .map((word) => word[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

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

  if (!read) return null;
  const needCount = read.board.need.length + read.board.pings.length;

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
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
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
        </PopoverTrigger>
        <PopoverPopup side="right" align="end" sideOffset={12} padding="none">
          <Dashboard board={read.board} readAt={read.at} onOpen={openLink} />
        </PopoverPopup>
      </Popover>
    </div>
  );
}

function Dashboard({
  board,
  readAt,
  onOpen,
}: {
  readonly board: PortfolioDashboard;
  readonly readAt: number;
  readonly onOpen: (url: string | null) => void;
}) {
  const gt = useGT();
  const [allNeed, setAllNeed] = useState(false);
  const [allPulls, setAllPulls] = useState(false);
  const now = board.writtenAt;
  const needCount = board.need.length + board.pings.length;
  const oldest = Math.min(
    ...board.need.map((chat) => chat.updated ?? now),
    ...board.pings.map((ping) => ping.received ?? now),
    now,
  );
  const movable = board.flags.filter((flag) => flag.move !== null).length;
  const inReview = board.pullRequests.filter((pull) => /review/i.test(pull.status ?? "")).length;
  const syncedMinutes = Math.max(0, Math.round((readAt - board.writtenAt) / 60));
  const needRows = [
    ...board.pings.map((ping) => (
      <Row
        key={`ping:${ping.id}`}
        lead={
          <Avatar className="bg-muted text-foreground">
            {ping.source === "email" ? <MailIcon /> : <MessagesSquareIcon />}
          </Avatar>
        }
        title={ping.ask}
        detail={`${ping.from} · ${ping.chat}`}
        trail={<Age>{shortAge(now, ping.received)}</Age>}
        onClick={() => onOpen(ping.url)}
      />
    )),
    ...board.need.map((chat) => <ChatRow key={chat.id} chat={chat} now={now} onOpen={onOpen} />),
  ];
  const pulls = allPulls ? board.pullRequests : board.pullRequests.slice(0, SIDE_LIMIT);

  return (
    <div className="flex max-h-[calc(100vh-2rem)] w-190 max-w-[calc(100vw-2rem)] flex-col gap-3.5 overflow-y-auto p-4">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight">
            <span className="text-destructive-foreground tabular-nums">{needCount}</span>{" "}
            {gt`things need you`}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {gt`${{ people: board.pings.length }} from people · ${{ chats: board.need.length }} chats · ${{ flags: board.flags.length }} tickets out of sync`}
          </p>
        </div>
        <p className="flex shrink-0 items-center gap-1.5 text-2xs text-muted-foreground">
          <span aria-hidden className="size-1.5 rounded-full bg-success ring-3 ring-success/20" />
          {syncedMinutes === 0
            ? gt`Synced just now`
            : gt`Synced ${{ minutes: syncedMinutes }}m ago`}
        </p>
      </header>

      <div className="grid grid-cols-4 gap-2">
        <Tile
          tone="need"
          count={needCount}
          label={gt`Need you`}
          detail={
            needCount > 0 ? gt`oldest waiting ${{ age: shortAge(now, oldest) }}` : gt`all clear`
          }
        />
        <Tile
          tone="flags"
          count={board.flags.length}
          label={gt`Out of sync`}
          detail={gt`${{ movable }} ready to move`}
        />
        <Tile
          tone="pulls"
          count={board.pullRequests.length}
          label={gt`Open PRs`}
          detail={gt`${{ inReview }} in Code Review`}
        />
        <Tile
          tone="working"
          count={board.working.length}
          label={gt`Working`}
          detail={gt`agents running now`}
        />
      </div>

      <div className="grid grid-cols-5 items-start gap-3">
        <Panel className="col-span-3" title={gt`Need you`} count={needCount}>
          {needRows.length === 0 ? <Empty>{gt`Nothing needs you`}</Empty> : null}
          {allNeed ? needRows : needRows.slice(0, NEED_LIMIT)}
          {needRows.length > NEED_LIMIT ? (
            <More onClick={() => setAllNeed((value) => !value)}>
              {allNeed ? gt`Show fewer` : gt`Show ${{ hidden: needRows.length - NEED_LIMIT }} more`}
            </More>
          ) : null}
        </Panel>
        <div className="col-span-2 flex min-w-0 flex-col gap-3">
          <Panel title={gt`Pull requests`} count={board.pullRequests.length}>
            {board.pullRequests.length === 0 ? <Empty>{gt`No open pull requests`}</Empty> : null}
            {pulls.map((pull) => (
              <Row
                key={`${pull.repo}:${pull.id}`}
                lead={<Key>#{pull.id}</Key>}
                title={pull.title}
                trail={
                  pull.status ? (
                    <Badge size="sm" variant={/review/i.test(pull.status) ? "warning" : "info"}>
                      {pull.status}
                    </Badge>
                  ) : null
                }
                onClick={() => onOpen(pull.url)}
              />
            ))}
            {board.pullRequests.length > SIDE_LIMIT ? (
              <More onClick={() => setAllPulls((value) => !value)}>
                {allPulls
                  ? gt`Show fewer`
                  : gt`Show ${{ hidden: board.pullRequests.length - SIDE_LIMIT }} more`}
              </More>
            ) : null}
          </Panel>
          <Panel title={gt`Out of sync`} count={board.flags.length}>
            {board.flags.length === 0 ? <Empty>{gt`Tickets match their PRs`}</Empty> : null}
            {board.flags.map((flag) => (
              <Row
                key={flag.key}
                lead={<Key>{flag.key}</Key>}
                detail={flag.message}
                trail={
                  flag.move ? (
                    <Badge size="sm" variant="success">
                      → {flag.move}
                    </Badge>
                  ) : null
                }
                onClick={() => onOpen(flag.url)}
              />
            ))}
          </Panel>
          <Panel title={gt`Working`} count={board.working.length}>
            {board.working.length === 0 ? <Empty>{gt`No agents running`}</Empty> : null}
            {board.working.map((chat) => (
              <ChatRow key={chat.id} chat={chat} now={now} onOpen={onOpen} />
            ))}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function ChatRow({
  chat,
  now,
  onOpen,
}: {
  readonly chat: PortfolioChat;
  readonly now: number;
  readonly onOpen: (url: string | null) => void;
}) {
  return (
    <Row
      lead={<Avatar className={projectTone(chat.project)}>{initials(chat.projectName)}</Avatar>}
      title={chat.title}
      detail={chat.next || chat.projectName}
      trail={<Age>{shortAge(now, chat.updated)}</Age>}
      onClick={() => onOpen(chat.url)}
    />
  );
}

function Tile(props: {
  readonly tone: keyof typeof TONES;
  readonly count: number;
  readonly label: string;
  readonly detail: string;
}) {
  return (
    <div className={cn("min-w-0 rounded-xl border px-3 py-2.5", TONES[props.tone])}>
      <div className="text-2xl leading-tight font-bold tabular-nums">{props.count}</div>
      <div className="mt-0.5 truncate text-xs text-foreground/80">{props.label}</div>
      <div className="truncate text-2xs text-muted-foreground">{props.detail}</div>
    </div>
  );
}

function Panel(props: {
  readonly title: string;
  readonly count: number;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "min-w-0 overflow-hidden rounded-xl border border-border bg-background",
        props.className,
      )}
    >
      <h3 className="flex items-center justify-between border-b border-border px-3 py-2 text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
        {props.title}
        <span className="tabular-nums">{props.count}</span>
      </h3>
      <ul className="flex flex-col divide-y divide-border/60">{props.children}</ul>
    </section>
  );
}

function Row(props: {
  readonly lead: ReactNode;
  readonly title?: string;
  readonly detail?: string;
  readonly trail?: ReactNode;
  readonly onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={props.onClick}
        className="flex w-full min-w-0 items-center gap-2.5 px-3 py-2 text-left hover:bg-accent/50"
      >
        {props.lead}
        <span className="flex min-w-0 flex-1 flex-col">
          {props.title ? (
            <span className="truncate text-sm font-medium text-foreground/90">{props.title}</span>
          ) : null}
          {props.detail ? (
            <span className="truncate text-xs text-muted-foreground">{props.detail}</span>
          ) : null}
        </span>
        {props.trail}
      </button>
    </li>
  );
}

function Avatar(props: { readonly className: string; readonly children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-lg text-2xs font-bold [&>svg]:size-3.5",
        props.className,
      )}
    >
      {props.children}
    </span>
  );
}

function Key({ children }: { readonly children: ReactNode }) {
  return <span className="shrink-0 font-mono text-xs text-foreground/80">{children}</span>;
}

function Age({ children }: { readonly children: ReactNode }) {
  return <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">{children}</span>;
}

function Empty({ children }: { readonly children: ReactNode }) {
  return <li className="px-3 py-2 text-xs text-muted-foreground/70">{children}</li>;
}

function More(props: { readonly onClick: () => void; readonly children: ReactNode }) {
  return (
    <li>
      <button
        type="button"
        onClick={props.onClick}
        className="w-full px-3 py-1.5 text-left text-xs text-muted-foreground hover:text-foreground"
      >
        {props.children}
      </button>
    </li>
  );
}
