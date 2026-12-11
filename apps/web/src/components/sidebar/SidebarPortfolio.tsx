// Fork-only: Portfolio Bar's "Need you" list at the foot of the sidebar. It reads glance.json from
// this machine through the local T3 server, so it shows only where that file exists.
import { useAtomValue } from "@effect/atom-react";
import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import {
  ChevronRightIcon,
  MailIcon,
  MessageCircleIcon,
  MessagesSquareIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import { useGT } from "gt-react";
import { useEffect, useState } from "react";

import { cn } from "../../lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { projectEnvironment } from "../../state/projects";
import { buildThreadRouteParams } from "../../threadRoutes";
import { useSectionOpen } from "../chat/ThreadDetailsCollapsible";
import {
  parsePortfolioGlance,
  PORTFOLIO_GLANCE_PATH,
  type PortfolioGlance,
  type PortfolioItem,
} from "./portfolioGlance.logic";

const REFRESH_MS = 60_000;

const ICONS: Record<"email" | "message" | "chat" | "outOfSync", LucideIcon> = {
  email: MailIcon,
  message: MessagesSquareIcon,
  chat: MessageCircleIcon,
  outOfSync: TriangleAlertIcon,
};

function iconKey(item: PortfolioItem): keyof typeof ICONS {
  if (item.kind !== "person") return item.kind;
  return item.source === "gmail" || item.source === "email" ? "email" : "message";
}

async function readGlance(environmentId: string): Promise<PortfolioGlance | null> {
  const result = await executeAtomQuery(
    appAtomRegistry,
    projectEnvironment.readFile({
      environmentId: environmentId as EnvironmentId,
      input: { cwd: "/", relativePath: PORTFOLIO_GLANCE_PATH, allowMissing: true },
    }),
    { label: "Read Portfolio glance", reportFailure: false, refresh: true },
  );
  if (result._tag === "Failure" || result.value.exists === false) return null;
  return parsePortfolioGlance(result.value.contents);
}

export function SidebarPortfolio() {
  const gt = useGT();
  const environmentId = useAtomValue(localEnvironmentIdAtom);
  // The read time comes with the file, since render may not read the clock.
  const [read, setRead] = useState<{ glance: PortfolioGlance; at: number } | null>(null);
  const [open, toggle] = useSectionOpen("sidebarPortfolio", true);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls a file the Portfolio map job rewrites outside T3, which no store can observe
  useEffect(() => {
    if (environmentId === null) return;
    let cancelled = false;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void readGlance(environmentId).then((next) => {
        if (!cancelled) setRead(next ? { glance: next, at: Date.now() } : null);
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
  const { glance } = read;
  const groups = [
    { kind: "person", label: gt`From people` },
    { kind: "chat", label: gt`Chats` },
    { kind: "outOfSync", label: gt`Out of sync` },
  ] as const;
  const minutesAgo =
    glance.writtenAt === null
      ? null
      : Math.max(0, Math.round((read.at / 1000 - glance.writtenAt) / 60));

  return (
    <section
      aria-label={gt`Need you`}
      className="flex max-h-80 shrink-0 flex-col border-t border-border/60 px-2 pt-1 pb-1.5"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="flex h-8 w-full min-w-0 items-center gap-1.5 px-2 text-left text-xs font-medium text-muted-foreground select-none hover:text-foreground"
      >
        <ChevronRightIcon
          aria-hidden
          className={cn("size-3 shrink-0 transition-transform", open && "rotate-90")}
        />
        <span className="min-w-0 flex-1 truncate">{gt`Need you`}</span>
        <span
          className={cn(
            "shrink-0 rounded-full px-1.5 text-2xs tabular-nums",
            glance.items.length > 0
              ? "bg-destructive/15 text-destructive-foreground"
              : "text-muted-foreground",
          )}
        >
          {glance.items.length}
        </span>
      </button>
      {open ? (
        <div className="min-h-0 overflow-y-auto">
          {glance.items.length === 0 ? (
            <p className="px-2.5 py-1 text-xs text-muted-foreground/70">{gt`Nothing needs you`}</p>
          ) : null}
          {groups.map((group) => {
            const items = glance.items.filter((item) => item.kind === group.kind);
            if (items.length === 0) return null;
            return (
              <div key={group.kind} className="pb-1">
                <div className="px-2.5 pt-1 pb-0.5 text-2xs font-medium tracking-wide text-muted-foreground/70 uppercase">
                  {group.label} · {items.length}
                </div>
                <ul className="flex flex-col">
                  {items.map((item) => (
                    <PortfolioRow key={item.id} item={item} />
                  ))}
                </ul>
              </div>
            );
          })}
          {minutesAgo !== null ? (
            <p className="px-2.5 pt-0.5 text-2xs text-muted-foreground/60">
              {minutesAgo === 0 ? gt`Synced just now` : gt`Synced ${{ minutes: minutesAgo }}m ago`}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function PortfolioRow({ item }: { readonly item: PortfolioItem }) {
  const navigate = useNavigate();
  const Icon = ICONS[iconKey(item)];
  const content = (
    <>
      <Icon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-foreground/90">{item.title}</span>
        {item.body ? <span className="truncate text-muted-foreground">{item.body}</span> : null}
      </span>
    </>
  );
  const className =
    "flex w-full min-w-0 items-start gap-2 rounded-md px-2.5 py-1 text-left text-xs hover:bg-accent/50";
  if (item.thread) {
    const { environmentId, threadId } = item.thread;
    return (
      <li>
        <button
          type="button"
          className={className}
          onClick={() =>
            void navigate({
              to: "/$environmentId/$threadId",
              params: buildThreadRouteParams(
                scopeThreadRef(environmentId as EnvironmentId, threadId as ThreadId),
              ),
            })
          }
        >
          {content}
        </button>
      </li>
    );
  }
  return (
    <li>
      {item.url ? (
        <a href={item.url} target="_blank" rel="noreferrer" className={className}>
          {content}
        </a>
      ) : (
        <div className={className}>{content}</div>
      )}
    </li>
  );
}
