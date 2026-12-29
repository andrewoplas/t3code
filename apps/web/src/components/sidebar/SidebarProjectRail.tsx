// Fork-only: a narrow rail of projects beside the thread list, pinned ones first. A click shows one.
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import {
  resolveThreadListRowStatus,
  threadHasUnseenCompletion,
} from "@t3tools/client-runtime/state/thread-list";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useGT } from "gt-react";
import { EyeIcon, FolderOpenIcon, LayersIcon } from "lucide-react";
import type { ReactNode } from "react";

import { formatShortcutLabel } from "../../keybindings";
import { cn } from "../../lib/utils";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { useUiStateStore } from "../../uiStateStore";
import { isSettledThread } from "../chat/chiefBoard.logic";
import { useSectionOpen } from "../chat/ThreadDetailsCollapsible";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { ProjectFavicon } from "../ProjectFavicon";
import { ScrollArea } from "../ui/scroll-area";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useChatStatusRecords, useChatStatusRefresh } from "./chatStatus";
import { resolveChatStatus, type ChatStatusRecord } from "./chatStatus.logic";
import { WATCH_SHORTCUT, WatchShortcut } from "./SidebarWatchedThreads";
import { watchedThreads } from "./watchedThreads.logic";
import {
  combineBadges,
  railBadges,
  railDevices,
  railGroupsOnDevices,
  railProjects,
  railSelection,
  type RailBadge,
  type RailThreadState,
} from "./sidebarProjectRail.logic";

/** A thread's badge. Settled and archived threads are out of the way and count for nothing. */
function threadState(
  thread: EnvironmentThreadShell,
  record: ChatStatusRecord | undefined,
  localLastVisitedAt: string | undefined,
): RailThreadState {
  if (thread.archivedAt != null || isSettledThread(thread)) return null;
  if (resolveChatStatus(thread, record) === "needsYou") return "needsYou";
  const status = resolveThreadListRowStatus(thread);
  if (status === "failed") return "failed";
  const seen = {
    ...thread,
    lastVisitedAt: resolveThreadLastVisitedAt(thread.lastVisitedAt, localLastVisitedAt),
  };
  return status === "ready" && threadHasUnseenCompletion(seen) ? "unread" : null;
}

export function SidebarProjectRail(props: {
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly selectedKeys: ReadonlyArray<string>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  /** The device tab picked above the list; the rail then lists and counts only that device. */
  readonly device: EnvironmentId | null;
  /** Connected devices, by id. A project only on a disconnected one leaves the rail. */
  readonly connectedDevices: ReadonlyMap<EnvironmentId, string>;
  /** The watched view: its threads' keys, whether the sidebar lists them, and the switch. */
  readonly watchedKeys: ReadonlyArray<string>;
  readonly watching: boolean;
  readonly onWatchingChange: (watching: boolean) => void;
  readonly onSelect: (keys: readonly string[]) => void;
  /** Shift or Cmd/Ctrl click adds a project to the ones shown. */
  readonly onToggle: (key: string) => void;
  readonly onOpenSettings: (group: SidebarProjectSnapshot) => void;
}) {
  const gt = useGT();
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  useChatStatusRefresh();
  const records = useChatStatusRecords();
  const [othersOpen, toggleOthers] = useSectionOpen("railOtherProjects", false);
  const devices = railDevices(props.device, new Set(props.connectedDevices.keys()));
  const threads =
    devices === null
      ? props.threads
      : props.threads.filter((thread) => devices.has(thread.environmentId));
  const { pinned, others } = railProjects(
    railGroupsOnDevices(props.groups, devices, props.threads),
  );
  if (pinned.length + others.length === 0) return null;
  const badges = railBadges([...pinned, ...others], threads, (thread) =>
    threadState(
      thread,
      records.get(thread.id),
      localLastVisitedAtById[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
    ),
  );
  const watched = watchedThreads(props.threads, props.watchedKeys);
  const watchedNeedYou = watched.filter(
    (thread) => resolveChatStatus(thread, records.get(thread.id)) === "needsYou",
  ).length;
  const projectButton = (group: SidebarProjectSnapshot) => (
    <RailButton
      key={group.projectKey}
      label={group.displayName}
      active={props.selectedKeys.includes(group.projectKey)}
      badge={badges.get(group.projectKey)}
      onClick={(event) =>
        event.shiftKey || event.metaKey || event.ctrlKey
          ? props.onToggle(group.projectKey)
          : props.onSelect(railSelection(props.selectedKeys, group.projectKey))
      }
      onContextMenu={() => props.onOpenSettings(group)}
    >
      <ProjectFavicon
        project={group}
        fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
        className="size-5 shrink-0"
        // Loads an icon only once its button has been on screen for a moment, as the menu does.
        defer
      />
    </RailButton>
  );
  return (
    <nav
      aria-label={gt`Projects`}
      className="flex w-11 shrink-0 flex-col border-e border-sidebar-border/60"
    >
      <WatchShortcut active={props.watching} onChange={props.onWatchingChange} />
      <ScrollArea hideScrollbars className="min-h-0 flex-1">
        <ul className="flex flex-col items-center gap-1 py-1.5">
          <RailButton
            label={gt`All projects`}
            active={props.selectedKeys.length === 0 && !props.watching}
            onClick={() => props.onSelect([])}
          >
            <LayersIcon aria-hidden className="size-4" />
          </RailButton>
          <RailButton
            label={`${gt`Watched threads`} (${formatShortcutLabel(WATCH_SHORTCUT)})`}
            active={props.watching}
            badge={
              watchedNeedYou > 0
                ? { kind: "needsYou", count: watchedNeedYou }
                : watched.length > 0
                  ? { kind: "total", count: watched.length }
                  : undefined
            }
            onClick={() => props.onWatchingChange(!props.watching)}
          >
            <EyeIcon aria-hidden className="size-4" />
          </RailButton>
          <li aria-hidden className="my-0.5 h-px w-4 bg-sidebar-border" />
          {pinned.map(projectButton)}
          {pinned.length > 0 && others.length > 0 ? (
            <li aria-hidden className="my-0.5 h-px w-4 bg-sidebar-border" />
          ) : null}
          {/* Unpinned projects share one folder tile, which opens in place. A lone one needs none. */}
          {others.length < 2 ? (
            others.map(projectButton)
          ) : (
            <li
              className={cn(
                "list-none rounded-xl py-0.5 transition-colors duration-200 ease-out motion-reduce:transition-none",
                othersOpen ? "bg-sidebar-row-hover/70" : "bg-transparent",
              )}
            >
              <ul className="flex flex-col items-center">
                <RailButton
                  label={gt`Other projects`}
                  active={
                    !othersOpen &&
                    others.some((group) => props.selectedKeys.includes(group.projectKey))
                  }
                  badge={
                    othersOpen
                      ? undefined
                      : combineBadges(others.map((group) => badges.get(group.projectKey)))
                  }
                  onClick={toggleOthers}
                >
                  {/* The closed tile's icons and the open folder swap places as it opens. */}
                  <span
                    aria-hidden
                    className={cn(
                      "grid grid-cols-2 gap-0.5 rounded-md bg-sidebar-row-hover p-1 transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-none",
                      othersOpen && "scale-50 opacity-0",
                    )}
                  >
                    {others.slice(0, 4).map((group) => (
                      <ProjectFavicon
                        key={group.projectKey}
                        project={group}
                        fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
                        className="size-3 shrink-0"
                        defer
                      />
                    ))}
                  </span>
                  <FolderOpenIcon
                    aria-hidden
                    className={cn(
                      "absolute size-4 transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-none",
                      !othersOpen && "scale-50 opacity-0",
                    )}
                  />
                </RailButton>
                {/* The row grows from nothing, so the projects slide out from under the tile. */}
                <li
                  inert={!othersOpen}
                  className={cn(
                    "grid list-none transition-[grid-template-rows,opacity] duration-250 ease-out motion-reduce:transition-none",
                    othersOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                  )}
                >
                  <div className="min-h-0 overflow-y-clip">
                    <ul
                      className={cn(
                        "flex flex-col items-center gap-1 pt-1 transition-[translate] duration-250 ease-out motion-reduce:transition-none",
                        !othersOpen && "-translate-y-2",
                      )}
                    >
                      {others.map(projectButton)}
                    </ul>
                  </div>
                </li>
              </ul>
            </li>
          )}
        </ul>
      </ScrollArea>
    </nav>
  );
}

function RailButton(props: {
  readonly label: string;
  readonly active: boolean;
  readonly badge?: RailBadge | undefined;
  readonly onClick: (event: React.MouseEvent) => void;
  readonly onContextMenu?: () => void;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const badge = props.badge;
  const badgeText =
    badge === undefined
      ? null
      : badge.kind === "needsYou"
        ? gt`${{ count: badge.count }} need you`
        : badge.kind === "total"
          ? String(badge.count)
          : badge.kind === "failed"
            ? gt`a thread failed`
            : gt`finished, not read yet`;
  return (
    <li className="relative list-none">
      {/* A bar on the rail's edge marks the project shown. */}
      {props.active ? (
        <span aria-hidden className="absolute inset-y-2 -start-1 w-0.5 rounded-full bg-primary" />
      ) : null}
      <SharedTooltipTrigger
        side="right"
        label={badgeText === null ? props.label : `${props.label} · ${badgeText}`}
        render={
          <button
            type="button"
            aria-pressed={props.active}
            aria-label={badgeText === null ? props.label : `${props.label}, ${badgeText}`}
            onClick={props.onClick}
            onContextMenu={(event) => {
              if (!props.onContextMenu) return;
              event.preventDefault();
              props.onContextMenu();
            }}
            className={cn(
              "relative flex size-9 items-center justify-center rounded-lg text-sidebar-muted-foreground outline-none transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              props.active && "bg-sidebar-row-active text-sidebar-foreground",
            )}
          />
        }
      >
        {props.children}
        {badge?.kind === "unread" ? (
          <span
            aria-hidden
            className="absolute end-1 top-1 size-2 rounded-full bg-success ring-2 ring-sidebar"
          />
        ) : badge ? (
          <span
            aria-hidden
            className={cn(
              "absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-3xs leading-none font-semibold tabular-nums ring-2 ring-sidebar",
              badge.kind === "total" ? "bg-muted text-foreground" : "bg-destructive text-white",
            )}
          >
            {badge.kind === "failed" ? "!" : badge.count > 9 ? "9+" : badge.count}
          </span>
        ) : null}
      </SharedTooltipTrigger>
    </li>
  );
}
