// Fork-only: a narrow rail of pinned projects beside the thread list. A click shows one project.
import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useGT } from "gt-react";
import { LayersIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../lib/utils";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { ProjectFavicon } from "../ProjectFavicon";
import { ScrollArea } from "../ui/scroll-area";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { projectsWaiting, railProjects, railSelection } from "./sidebarProjectRail.logic";

export function SidebarProjectRail(props: {
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly selectedKeys: ReadonlyArray<string>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly onSelect: (keys: readonly string[]) => void;
  /** Shift or Cmd/Ctrl click adds a project to the ones shown. */
  readonly onToggle: (key: string) => void;
  readonly onOpenSettings: (group: SidebarProjectSnapshot) => void;
}) {
  const gt = useGT();
  const pinned = railProjects(props.groups);
  if (pinned.length === 0) return null;
  const waiting = projectsWaiting(pinned, props.threads);
  return (
    <nav
      aria-label={gt`Pinned projects`}
      className="flex w-11 shrink-0 flex-col border-e border-sidebar-border/60"
    >
      <ScrollArea hideScrollbars className="min-h-0 flex-1">
        <ul className="flex flex-col items-center gap-1 py-1.5">
          <RailButton
            label={gt`All projects`}
            active={props.selectedKeys.length === 0}
            onClick={() => props.onSelect([])}
          >
            <LayersIcon aria-hidden className="size-4" />
          </RailButton>
          <li aria-hidden className="my-0.5 h-px w-4 bg-sidebar-border" />
          {pinned.map((group) => (
            <RailButton
              key={group.projectKey}
              label={group.displayName}
              active={props.selectedKeys.includes(group.projectKey)}
              waiting={waiting.has(group.projectKey)}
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
              />
            </RailButton>
          ))}
        </ul>
      </ScrollArea>
    </nav>
  );
}

function RailButton(props: {
  readonly label: string;
  readonly active: boolean;
  readonly waiting?: boolean;
  readonly onClick: (event: React.MouseEvent) => void;
  readonly onContextMenu?: () => void;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  return (
    <li className="relative list-none">
      {/* A bar on the rail's edge marks the project shown. */}
      {props.active ? (
        <span aria-hidden className="absolute inset-y-2 -start-1 w-0.5 rounded-full bg-primary" />
      ) : null}
      <SharedTooltipTrigger
        side="right"
        label={props.label}
        render={
          <button
            type="button"
            aria-pressed={props.active}
            aria-label={
              props.waiting ? gt`${{ project: props.label }}, waiting for you` : props.label
            }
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
        {props.waiting ? (
          <span
            aria-hidden
            className="absolute end-1 top-1 size-2 rounded-full bg-warning ring-2 ring-sidebar"
          />
        ) : null}
      </SharedTooltipTrigger>
    </li>
  );
}
