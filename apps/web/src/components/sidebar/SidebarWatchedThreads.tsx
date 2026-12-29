// Fork-only: the watched view. The rail's eye lists the watched threads in the sidebar, from every
// project and machine, the way a project's icon lists that project.
import { matchesKeybindingShortcut } from "@t3tools/shared/keybindings";
import * as Schema from "effect/Schema";
import { useEffect, useEffectEvent, useRef } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useSidebar } from "../ui/sidebar";
import { NO_WATCHED_THREADS, WATCHED_THREADS_KEY, WatchedThreadKeys } from "./watchedThreads.logic";

// Not one of T3's own commands: the server checks those names, so a fork cannot add one.
export const WATCH_SHORTCUT = {
  key: "w",
  modKey: true,
  shiftKey: true,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
} as const;

/** The watched threads' keys, and whether the sidebar lists only those. */
export function useWatchView() {
  const [keys] = useLocalStorage(WATCHED_THREADS_KEY, NO_WATCHED_THREADS, WatchedThreadKeys);
  const [active, setActive] = useLocalStorage("t3code:fork:watch-view", false, Schema.Boolean);
  return { keys, active, setActive };
}

/** Leaves the watched view when another thread is opened that it does not list. */
export function useLeaveWatchView(
  view: ReturnType<typeof useWatchView>,
  routeThreadKey: string | null,
) {
  const previous = useRef(routeThreadKey);
  const onRoute = useEffectEvent((opened: string | null) => {
    const changed = previous.current !== opened;
    previous.current = opened;
    if (changed && view.active && opened !== null && !view.keys.includes(opened)) {
      view.setActive(false);
    }
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- route changes arrive from history, links and the palette, so no single handler can leave the view
  useEffect(() => onRoute(routeThreadKey), [routeThreadKey]);
}

/** Cmd/Ctrl+Shift+W switches the view, and opens a collapsed sidebar to show it. */
export function WatchShortcut(props: {
  readonly active: boolean;
  readonly onChange: (active: boolean) => void;
}) {
  const { open, setOpen } = useSidebar();
  const toggle = useEffectEvent(() => {
    if (!open) setOpen(true);
    props.onChange(!open || !props.active);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- window keydown listener that switches the view on its shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        !matchesKeybindingShortcut(event, WATCH_SHORTCUT, navigator.platform)
      )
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
  return null;
}
