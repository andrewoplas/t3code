// Fork-only: a narrow rail of projects beside the thread list, pinned ones first. A click shows one.
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import {
  resolveThreadListRowStatus,
  threadHasUnseenCompletion,
} from "@t3tools/client-runtime/state/thread-list";
import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ContextMenuItem, ContextMenuSource } from "@t3tools/contracts/ipc";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useGT } from "gt-react";
import { EyeIcon, FolderIcon, LayersIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { formatShortcutLabel } from "../../keybindings";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { cn, randomUUID } from "../../lib/utils";
import { readLocalApi } from "../../localApi";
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
import { ProjectGroupNameDialog } from "./ProjectGroupNameDialog";
import {
  moveProjectToGroup,
  moveProjectToNamedGroup,
  NO_PROJECT_GROUPS,
  PROJECT_GROUPS_KEY,
  ProjectGroups,
  shiftProjectGroup,
  splitByProjectGroup,
  type ProjectGroup,
} from "./projectGroups.logic";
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

/** Where a menu opens, and what opened it. */
interface RailMenuPlace {
  readonly position: { x: number; y: number };
  readonly source: ContextMenuSource;
}
type OpenRailMenu = (place: RailMenuPlace) => void;

async function showRailMenu(
  items: ReadonlyArray<ContextMenuItem>,
  { position, source }: RailMenuPlace,
): Promise<string | null> {
  const api = readLocalApi();
  if (!api) return null;
  const clicked = await settlePromise(() => api.contextMenu.show(items, position, source));
  return clicked._tag === "Failure" ? null : clicked.value;
}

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
  const [groups, setGroups] = useLocalStorage(PROJECT_GROUPS_KEY, NO_PROJECT_GROUPS, ProjectGroups);
  const [naming, setNaming] = useState<
    { readonly projectKey: string } | { readonly group: ProjectGroup } | null
  >(null);
  const devices = railDevices(props.device, new Set(props.connectedDevices.keys()));
  const threads =
    devices === null
      ? props.threads
      : props.threads.filter((thread) => devices.has(thread.environmentId));
  const listed = railProjects(railGroupsOnDevices(props.groups, devices, props.threads));
  if (listed.pinned.length + listed.others.length === 0) return null;
  const { pinned, folders, others } = splitByProjectGroup(listed, groups);
  const badges = railBadges([...listed.pinned, ...listed.others], threads, (thread) =>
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
  const openProjectMenu = async (project: SidebarProjectSnapshot, place: RailMenuPlace) => {
    const key = project.projectKey;
    const current = groups.find((group) => group.projectKeys.includes(key));
    const clicked = await showRailMenu(
      [
        {
          id: "move",
          label: gt`Move to group`,
          children: [
            ...groups.map((group) => ({
              id: `group:${group.id}`,
              label: group.name,
              checked: group === current,
            })),
            { id: "new", label: gt`New group…`, separatorBefore: groups.length > 0 },
          ],
        },
        ...(current ? [{ id: "remove", label: gt`Remove from group` }] : []),
        { id: "settings", label: gt`Project settings`, separatorBefore: true },
      ],
      place,
    );
    if (clicked === "settings") props.onOpenSettings(project);
    else if (clicked === "new") setNaming({ projectKey: key });
    else if (clicked === "remove") setGroups((all) => moveProjectToGroup(all, key, null));
    else if (clicked?.startsWith("group:"))
      setGroups((all) => moveProjectToGroup(all, key, clicked.slice("group:".length)));
  };
  const openGroupMenu = async (
    { group, projects }: (typeof folders)[number],
    place: RailMenuPlace,
  ) => {
    const shown = folders.map((folder) => folder.group.id);
    const index = shown.indexOf(group.id);
    const clicked = await showRailMenu(
      [
        { id: "show", label: gt`Show only these projects` },
        { id: "rename", label: gt`Rename…`, separatorBefore: true },
        { id: "up", label: gt`Move up`, disabled: index === 0 },
        { id: "down", label: gt`Move down`, disabled: index === shown.length - 1 },
        { id: "ungroup", label: gt`Ungroup projects`, separatorBefore: true },
      ],
      place,
    );
    if (clicked === "show") props.onSelect(projects.map((project) => project.projectKey));
    else if (clicked === "rename") setNaming({ group });
    else if (clicked === "up" || clicked === "down")
      setGroups((all) => shiftProjectGroup(all, shown, group.id, clicked === "up" ? -1 : 1));
    else if (clicked === "ungroup")
      setGroups((all) => all.filter((other) => other.id !== group.id));
  };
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
      onContextMenu={(place) => void openProjectMenu(group, place)}
    >
      <ProjectFavicon
        project={group}
        fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
        // Fills the tile, as a server's picture does in Discord; a line icon keeps room around it.
        className="size-9 shrink-0 rounded-xl [&>svg]:size-5"
        // Loads an icon only once its button has been on screen for a moment, as the menu does.
        defer
      />
    </RailButton>
  );
  const folderProps = (projects: ReadonlyArray<SidebarProjectSnapshot>) => ({
    projects,
    active: projects.some((project) => props.selectedKeys.includes(project.projectKey)),
    badge: combineBadges(projects.map((project) => badges.get(project.projectKey))),
    renderProject: projectButton,
  });
  return (
    <nav
      aria-label={gt`Projects`}
      className="flex w-13 shrink-0 flex-col border-e border-sidebar-border/60"
    >
      <WatchShortcut active={props.watching} onChange={props.onWatchingChange} />
      <ScrollArea hideScrollbars className="min-h-0 flex-1">
        <ul className="flex flex-col items-center gap-2 pt-1.5 pb-2">
          <RailButton
            label={gt`All projects`}
            active={props.selectedKeys.length === 0 && !props.watching}
            onClick={() => props.onSelect([])}
          >
            <LayersIcon aria-hidden className="size-4.5" />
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
            <EyeIcon aria-hidden className="size-4.5" />
          </RailButton>
          <li aria-hidden className="my-0.5 h-px w-4 bg-sidebar-border" />
          {pinned.map(projectButton)}
          {folders.map((folder) => (
            <RailFolder
              key={folder.group.id}
              id={`railGroup:${folder.group.id}`}
              label={folder.group.name}
              {...folderProps(folder.projects)}
              onContextMenu={(place) => void openGroupMenu(folder, place)}
            />
          ))}
          {/* The projects left share one folder tile. A lone one needs none. */}
          {others.length < 2 ? (
            others.map(projectButton)
          ) : (
            <RailFolder
              id="railOtherProjects"
              label={gt`Other projects`}
              {...folderProps(others)}
            />
          )}
        </ul>
      </ScrollArea>
      {naming ? (
        <ProjectGroupNameDialog
          name={"group" in naming ? naming.group.name : ""}
          onSave={(name) =>
            setGroups((all) =>
              "group" in naming
                ? all.map((group) => (group.id === naming.group.id ? { ...group, name } : group))
                : moveProjectToNamedGroup(all, naming.projectKey, name, randomUUID()),
            )
          }
          onClose={() => setNaming(null)}
        />
      ) : null}
    </nav>
  );
}

/** Projects that share one tile, which opens in place. Its open state is kept under `id`. */
function RailFolder(props: {
  readonly id: string;
  readonly label: string;
  readonly projects: ReadonlyArray<SidebarProjectSnapshot>;
  readonly active: boolean;
  readonly badge: RailBadge | undefined;
  readonly renderProject: (project: SidebarProjectSnapshot) => ReactNode;
  readonly onContextMenu?: OpenRailMenu;
}) {
  const [open, toggle] = useSectionOpen(props.id, false);
  return (
    // One capsule, open or closed, so a folder reads as a single thing that grows.
    <li className="relative w-11 list-none rounded-2xl bg-sidebar-row-hover py-1">
      <ul className="flex flex-col items-center">
        <RailButton
          label={props.label}
          bare
          active={!open && props.active}
          badge={open ? undefined : props.badge}
          onClick={toggle}
          {...(props.onContextMenu ? { onContextMenu: props.onContextMenu } : {})}
        >
          {/* The closed tile's icons and the open folder swap places as it opens. */}
          <span
            aria-hidden
            className={cn(
              "grid size-9 grid-cols-2 content-start gap-1 transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-none",
              open && "scale-50 opacity-0",
            )}
          >
            {props.projects.slice(0, 4).map((project) => (
              <ProjectFavicon
                key={project.projectKey}
                project={project}
                fallbackProjects={groupIconFallbacks(project.memberProjects, project)}
                className="size-4 shrink-0"
                defer
              />
            ))}
          </span>
          <FolderIcon
            aria-hidden
            className={cn(
              "absolute size-5 fill-current text-primary transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-none",
              !open && "scale-50 opacity-0",
            )}
          />
        </RailButton>
        {/* The row grows from nothing, so the projects slide out from under the tile. */}
        <li
          inert={!open}
          className={cn(
            "grid list-none transition-[grid-template-rows,opacity,margin] duration-250 ease-out motion-reduce:transition-none",
            // The list ends in room for the last badge, which hangs below its tile; the folder does
            // not grow for it.
            open ? "-mb-2 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
        >
          <div className="min-h-0 overflow-y-clip">
            <ul
              className={cn(
                "flex flex-col items-center gap-2 pt-1 pb-2 transition-[translate] duration-250 ease-out motion-reduce:transition-none",
                !open && "-translate-y-2",
              )}
            >
              {props.projects.map(props.renderProject)}
            </ul>
          </div>
        </li>
      </ul>
    </li>
  );
}

function RailButton(props: {
  readonly label: string;
  readonly active: boolean;
  readonly badge?: RailBadge | undefined;
  readonly onClick: (event: React.MouseEvent) => void;
  readonly onContextMenu?: OpenRailMenu;
  /** Without a tile of its own, inside a folder's capsule. */
  readonly bare?: boolean;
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
    <li className="group/rail relative flex w-13 list-none justify-center">
      {/* The pill on the window's edge: tall on what is shown, short on hover, a dot when unread. */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute start-0 top-1/2 w-1 -translate-y-1/2 rounded-e-full bg-sidebar-foreground transition-[height,opacity,margin] duration-200 ease-out motion-reduce:transition-none",
          props.active
            ? "h-8"
            : badge?.kind === "unread"
              ? "h-2 group-any-hover/rail:h-5"
              : "h-0 opacity-0 group-any-hover/rail:h-5 group-any-hover/rail:opacity-100",
        )}
      />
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
              props.onContextMenu({
                position: { x: event.clientX, y: event.clientY },
                source: contextMenuSourceOf(event),
              });
            }}
            className={cn(
              "relative flex size-9 items-center justify-center rounded-xl text-sidebar-muted-foreground transition-colors hover:text-sidebar-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
              !props.bare && "bg-sidebar-row-hover",
              props.active && "text-sidebar-foreground",
            )}
          />
        }
      >
        {props.children}
        {badge && badge.kind !== "unread" ? (
          <span
            aria-hidden
            className={cn(
              "absolute -end-1 -bottom-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-3xs leading-none font-semibold tabular-nums ring-3 ring-sidebar",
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
