// Fork-only: a "Watching" section at the top of the sidebar with the threads Drew watches, from every
// project and machine, whatever the list below is filtered to.
import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { arrayElementsEqual } from "@t3tools/client-runtime/state/entities";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ContextMenuSource } from "@t3tools/contracts/ipc";
import { matchesKeybindingShortcut } from "@t3tools/shared/keybindings";
import { useNavigate } from "@tanstack/react-router";
import * as Atom from "effect/reactivity/Atom";
import { ChevronDownIcon, EyeIcon, XIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useEffect, useEffectEvent, useRef } from "react";
import { flushSync } from "react-dom";

import { contextMenuSourceOf } from "../../contextMenuSource";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { formatShortcutLabel } from "../../keybindings";
import { cn } from "../../lib/utils";
import { useProjects } from "../../state/entities";
import { environmentThreadShells } from "../../state/threads";
import { textDirection } from "../../textDirection";
import { buildThreadRouteParams } from "../../threadRoutes";
import { useSectionOpen } from "../chat/ThreadDetailsCollapsible";
import { ProjectFavicon, type ProjectFaviconProject } from "../ProjectFavicon";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebar } from "../ui/sidebar";
import { ChatStatusEdge, useChatStatusRecords, useChatStatusText } from "./chatStatus";
import { resolveChatStatus } from "./chatStatus.logic";
import { RelativeTimeLabel } from "./SidebarThreadRow";
import {
  NO_WATCHED_THREADS,
  orderWatchedThreads,
  setThreadWatched,
  WATCHED_THREADS_KEY,
  WatchedThreadKeys,
  watchedThreads,
} from "./watchedThreads.logic";

type OpenContextMenu = (
  threadRef: ScopedThreadRef,
  position: { x: number; y: number },
  source: ContextMenuSource,
) => void;

// Every shell change anywhere rebuilds the list; it is reused while the watched threads stay the
// same objects, so the section renders only when one of them changes.
const watchedThreadsAtomFamily = Atom.family((joinedKeys: string) => {
  const keys = new Set(joinedKeys === "" ? [] : joinedKeys.split("\n"));
  let previous: ReadonlyArray<EnvironmentThreadShell> = [];
  return Atom.make((get) => {
    const next = watchedThreads(get(environmentThreadShells.threadShellsAtom), keys);
    if (!arrayElementsEqual(previous, next)) previous = next;
    return previous;
  }).pipe(Atom.setIdleTTL(0), Atom.withLabel("fork-watched-threads"));
});

// Not one of T3's own commands: the server checks those names, so a fork cannot add one.
const SHORTCUT = {
  key: "w",
  modKey: true,
  shiftKey: true,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
} as const;

export function SidebarWatchedThreads(props: {
  /** The open thread's key, whose row is highlighted. */
  readonly activeKey: string | null;
  readonly onContextMenu: OpenContextMenu;
}) {
  const gt = useGT();
  const projects = useProjects();
  const [keys] = useLocalStorage(WATCHED_THREADS_KEY, NO_WATCHED_THREADS, WatchedThreadKeys);
  const threads = useAtomValue(watchedThreadsAtomFamily(keys.join("\n")));
  const records = useChatStatusRecords();
  const [open, toggleOpen] = useSectionOpen("watchedThreads", true);
  const { isMobile, setOpen: setSidebarOpen, setOpenMobile } = useSidebar();
  const section = useRef<HTMLElement>(null);

  // Jumps to the first watched thread from anywhere; pressed again there, it folds the section.
  const jump = useEffectEvent(() => {
    if (threads.length === 0) return;
    if (open && section.current?.contains(document.activeElement)) {
      toggleOpen();
      return;
    }
    // The rows have to be on screen before one can take focus.
    flushSync(() => {
      if (isMobile) setOpenMobile(true);
      else setSidebarOpen(true);
      if (!open) toggleOpen();
    });
    section.current?.querySelector<HTMLElement>("[data-watched-row]")?.focus();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window keydown listener that jumps to the section on its shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !matchesKeybindingShortcut(event, SHORTCUT, navigator.platform))
        return;
      if (event.target instanceof HTMLElement && event.target.closest("[data-keybinding-capture]"))
        return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) jump();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  if (threads.length === 0) return null;
  const statusOf = (thread: EnvironmentThreadShell) =>
    resolveChatStatus(thread, records.get(thread.id));
  const needsYou = threads.filter((thread) => statusOf(thread) === "needsYou").length;
  return (
    <section
      ref={section}
      aria-label={gt`Watched threads`}
      className="mt-1.5 border-b border-sidebar-border/60 pb-1.5"
    >
      <SharedTooltipTrigger
        side="right"
        label={`${gt`Watched threads`} (${formatShortcutLabel(SHORTCUT)})`}
        render={
          <button
            type="button"
            aria-expanded={open}
            onClick={toggleOpen}
            className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-xs font-medium text-sidebar-muted-foreground outline-none select-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          />
        }
      >
        <EyeIcon aria-hidden className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{gt`Watching`}</span>
        {needsYou > 0 ? (
          <span className="shrink-0 text-destructive-foreground">{gt`${{ count: needsYou }} need you`}</span>
        ) : null}
        <span className="shrink-0 font-normal tabular-nums">{threads.length}</span>
        <ChevronDownIcon aria-hidden className={cn("size-3 shrink-0", !open && "-rotate-90")} />
      </SharedTooltipTrigger>
      {open ? (
        <ul
          onKeyDown={(event) => {
            const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
            if (step === 0) return;
            const rows = [
              ...event.currentTarget.querySelectorAll<HTMLElement>("[data-watched-row]"),
            ];
            const current = rows.findIndex((row) =>
              row.closest("li")?.contains(event.target as Node),
            );
            event.preventDefault();
            // The sidebar's own arrow keys would move through the list below.
            event.stopPropagation();
            rows[Math.min(Math.max(current + step, 0), rows.length - 1)]?.focus();
          }}
          // A long list scrolls by itself, so the threads below always keep most of the sidebar.
          className="flex max-h-[35vh] flex-col gap-px overflow-y-auto"
        >
          {orderWatchedThreads(threads, statusOf).map((thread) => {
            const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
            return (
              <WatchedRow
                key={key}
                thread={thread}
                active={key === props.activeKey}
                project={
                  projects.find(
                    (project) =>
                      project.environmentId === thread.environmentId &&
                      project.id === thread.projectId,
                  ) ?? null
                }
                onContextMenu={props.onContextMenu}
              />
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

function WatchedRow({
  thread,
  project,
  active,
  onContextMenu,
}: {
  readonly thread: EnvironmentThreadShell;
  readonly project: (ProjectFaviconProject & { readonly title: string }) | null;
  readonly active: boolean;
  readonly onContextMenu: OpenContextMenu;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();
  const status = useChatStatusText(thread);
  const ref = scopeThreadRef(thread.environmentId, thread.id);
  const details = [project?.title, status].filter(Boolean).join(" · ");
  return (
    <li
      onContextMenu={(event) => {
        event.preventDefault();
        onContextMenu(ref, { x: event.clientX, y: event.clientY }, contextMenuSourceOf(event));
      }}
      className={cn(
        "group/watched relative shrink-0 overflow-hidden rounded-md",
        active ? "bg-sidebar-row-active" : "hover:bg-sidebar-row-hover",
      )}
    >
      <ChatStatusEdge thread={thread} />
      <SharedTooltipTrigger
        side="right"
        label={
          <span className="flex max-w-72 flex-col">
            <span className="font-medium">{thread.title}</span>
            <span className="line-clamp-3">{details}</span>
          </span>
        }
        render={
          <button
            type="button"
            data-watched-row
            aria-current={active ? "page" : undefined}
            aria-label={[thread.title, details].filter(Boolean).join(", ")}
            onClick={() => {
              if (isMobile) setOpenMobile(false);
              void navigate({
                to: "/$environmentId/$threadId",
                params: buildThreadRouteParams(ref),
              });
            }}
            className="flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-2.5 text-left text-sm text-sidebar-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          />
        }
      >
        {project ? <ProjectFavicon project={project} className="size-4 shrink-0" /> : null}
        <span className="min-w-0 flex-1 truncate" dir={textDirection(thread.title)}>
          {thread.title}
        </span>
        <span className="shrink-0 text-xs text-secondary-label tabular-nums group-has-[:focus-visible]/watched:opacity-0 group-any-hover/watched:opacity-0">
          <RelativeTimeLabel timestamp={thread.updatedAt} />
        </span>
      </SharedTooltipTrigger>
      <span className="absolute end-1 top-1 opacity-0 has-[:focus-visible]:opacity-100 group-any-hover/watched:opacity-100">
        <Button
          aria-label={gt`Stop watching ${{ title: thread.title }}`}
          size="icon-xs"
          variant="ghost"
          onClick={() => setThreadWatched(ref, false)}
        >
          <XIcon />
        </Button>
      </span>
    </li>
  );
}
