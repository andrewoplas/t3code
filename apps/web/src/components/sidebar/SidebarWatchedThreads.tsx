// Fork-only: an eye on the project rail with the number of watched threads. It opens them in a
// popup beside the rail, from every project, whatever the sidebar itself is filtered to.
import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { arrayElementsEqual } from "@t3tools/client-runtime/state/entities";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { matchesKeybindingShortcut } from "@t3tools/shared/keybindings";
import { useNavigate } from "@tanstack/react-router";
import * as Atom from "effect/reactivity/Atom";
import { EyeIcon, XIcon } from "lucide-react";
import { T, useGT } from "gt-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { formatShortcutLabel } from "../../keybindings";
import { cn } from "../../lib/utils";
import { useProjects } from "../../state/entities";
import { environmentThreadShells } from "../../state/threads";
import { textDirection } from "../../textDirection";
import { buildThreadRouteParams } from "../../threadRoutes";
import { ProjectFavicon, type ProjectFaviconProject } from "../ProjectFavicon";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebarMobile } from "../ui/sidebar";
import { ChatStatusEdge, useChatStatusRecords, useChatStatusText } from "./chatStatus";
import { resolveChatStatus } from "./chatStatus.logic";
import { RAIL_BUTTON_CLASS_NAME } from "./sidebarProjectRail.logic";
import { RelativeTimeLabel } from "./SidebarThreadRow";
import {
  NO_WATCHED_THREADS,
  orderWatchedThreads,
  setThreadWatched,
  WATCHED_THREADS_KEY,
  WatchedThreadKeys,
  watchedThreads,
} from "./watchedThreads.logic";

// Every shell change anywhere rebuilds the list; it is reused while the watched threads stay the
// same objects, so the rail renders only when one of them changes.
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

/** Where the popup opens from while the sidebar, and the eye in it, is slid out of view. */
const WINDOW_CORNER = {
  getBoundingClientRect: () => new DOMRect(8, window.innerHeight - 8, 0, 0),
};

export function SidebarWatchedThreads() {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const [fromCorner, setFromCorner] = useState(false);
  const eye = useRef<HTMLButtonElement>(null);
  const toggle = useEffectEvent(() => {
    const rect = eye.current?.getBoundingClientRect();
    setFromCorner(rect === undefined || rect.width === 0 || rect.right <= 0);
    setOpen(!open);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window keydown listener that toggles the popup on its shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !matchesKeybindingShortcut(event, SHORTCUT, navigator.platform))
        return;
      if (event.target instanceof HTMLElement && event.target.closest("[data-keybinding-capture]"))
        return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) toggle();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);
  const [keys] = useLocalStorage(WATCHED_THREADS_KEY, NO_WATCHED_THREADS, WatchedThreadKeys);
  const threads = useAtomValue(watchedThreadsAtomFamily(keys.join("\n")));
  const records = useChatStatusRecords();
  const statusOf = (thread: EnvironmentThreadShell) =>
    resolveChatStatus(thread, records.get(thread.id));
  const count = threads.length;
  const needsYou = threads.some((thread) => statusOf(thread) === "needsYou");
  return (
    <li className="relative list-none">
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next) setFromCorner(false);
          setOpen(next);
        }}
      >
        <SharedTooltipTrigger
          render={
            <PopoverTrigger
              render={
                <button
                  ref={eye}
                  type="button"
                  aria-label={gt`Watched threads: ${{ count }}`}
                  className={cn(
                    RAIL_BUTTON_CLASS_NAME,
                    open && "bg-sidebar-row-active text-sidebar-foreground",
                  )}
                />
              }
            />
          }
          side="right"
          label={`${gt`Watched threads`} (${formatShortcutLabel(SHORTCUT)})`}
        >
          <EyeIcon aria-hidden className="size-4" />
          {count > 0 ? (
            <span
              aria-hidden
              className={cn(
                "absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-3xs leading-none font-semibold tabular-nums ring-2 ring-sidebar",
                needsYou ? "bg-destructive text-white" : "bg-muted text-foreground",
              )}
            >
              {count > 99 ? "99+" : count}
            </span>
          ) : null}
        </SharedTooltipTrigger>
        <PopoverPopup
          side="right"
          align="start"
          sideOffset={10}
          width="lg"
          padding="none"
          anchor={fromCorner ? WINDOW_CORNER : undefined}
        >
          <div className="flex items-baseline justify-between gap-2 border-b border-border/60 px-3 py-2.5">
            <PopoverTitle>
              <T>Watched threads</T>
            </PopoverTitle>
            <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
          </div>
          {count === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              <T>Right-click a thread and choose Watch to keep an eye on it here.</T>
            </p>
          ) : (
            <WatchedList
              threads={orderWatchedThreads(threads, statusOf)}
              onOpen={() => setOpen(false)}
            />
          )}
        </PopoverPopup>
      </Popover>
    </li>
  );
}

function WatchedList(props: {
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly onOpen: () => void;
}) {
  const projects = useProjects();
  return (
    <ul
      onKeyDown={(event) => {
        const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
        if (step === 0) return;
        const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-watched-row]")];
        const current = rows.findIndex((row) => row.parentElement?.contains(event.target as Node));
        event.preventDefault();
        rows[Math.min(Math.max(current + step, 0), rows.length - 1)]?.focus();
      }}
      className="flex max-h-[min(28rem,60vh)] flex-col gap-0.5 overflow-y-auto p-1.5"
    >
      {props.threads.map((thread) => (
        <WatchedRow
          key={`${thread.environmentId}:${thread.id}`}
          thread={thread}
          project={
            projects.find(
              (project) =>
                project.environmentId === thread.environmentId && project.id === thread.projectId,
            ) ?? null
          }
          onOpen={props.onOpen}
        />
      ))}
    </ul>
  );
}

function WatchedRow({
  thread,
  project,
  onOpen,
}: {
  readonly thread: EnvironmentThreadShell;
  readonly project: (ProjectFaviconProject & { readonly title: string }) | null;
  readonly onOpen: () => void;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const status = useChatStatusText(thread);
  const ref = scopeThreadRef(thread.environmentId, thread.id);
  return (
    <li className="group/watched relative overflow-hidden rounded-md hover:bg-accent/50">
      <ChatStatusEdge thread={thread} />
      <button
        type="button"
        data-watched-row
        onClick={() => {
          onOpen();
          if (isMobile) setOpenMobile(false);
          void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) });
        }}
        className="flex w-full min-w-0 flex-col gap-0.5 rounded-md py-1.5 ps-3 pe-9 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="flex w-full min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          {project ? <ProjectFavicon project={project} className="size-3.5 shrink-0" /> : null}
          <span className="min-w-0 truncate">{project?.title}</span>
          <span aria-hidden>·</span>
          <span className="shrink-0 tabular-nums">
            <RelativeTimeLabel timestamp={thread.updatedAt} />
          </span>
        </span>
        <span
          className="w-full truncate text-sm font-medium text-foreground"
          dir={textDirection(thread.title)}
        >
          {thread.title}
        </span>
        {status === null ? null : (
          <span className="line-clamp-2 w-full text-xs text-muted-foreground">{status}</span>
        )}
      </button>
      <span className="absolute end-1.5 top-1.5 opacity-0 group-hover/watched:opacity-100 has-[:focus-visible]:opacity-100 pointer-coarse:opacity-100">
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
