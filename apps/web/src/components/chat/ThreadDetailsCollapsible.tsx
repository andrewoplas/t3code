// Fork-only: card sections below Summary start collapsed; opened ones are remembered on this device.
import { ChevronRightIcon } from "lucide-react";
import { useGT } from "gt-react";
import type { ReactNode } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { cn } from "../../lib/utils";
import { resolveStorage } from "../../lib/storage";

interface CollapseState {
  /** Only sections toggled away from their default are stored. */
  readonly expanded: Readonly<Record<string, boolean>>;
  readonly setOpen: (id: string, open: boolean) => void;
}

const useCollapseStore = create<CollapseState>()(
  persist(
    (set) => ({
      expanded: {},
      setOpen: (id, open) => set(({ expanded }) => ({ expanded: { ...expanded, [id]: open } })),
    }),
    {
      name: "t3code:fork:thread-details-expanded",
      storage: createJSONStorage(() =>
        resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined),
      ),
      partialize: (state) => ({ expanded: state.expanded }),
    },
  ),
);

/** Whether a section is open, and a toggle; `defaultOpen` applies until the user toggles it. */
export function useSectionOpen(id: string, defaultOpen: boolean) {
  const open = useCollapseStore((state) => state.expanded[id] ?? defaultOpen);
  const setOpen = useCollapseStore((state) => state.setOpen);
  return [open, () => setOpen(id, !open)] as const;
}

/** A header that shows or hides a section; Summary draws its own header, so it passes through. */
export function ThreadDetailsCollapsible(props: {
  readonly id: string;
  readonly title: string;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const [open, toggle] = useSectionOpen(props.id, false);
  if (props.id === "summary") return props.children;
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-label={
          open ? gt`Collapse ${{ section: props.title }}` : gt`Expand ${{ section: props.title }}`
        }
        onClick={toggle}
        className="flex h-8 w-full min-w-0 items-center gap-1.5 px-4 text-left text-2xs font-medium text-muted-foreground select-none hover:text-foreground"
      >
        <ChevronRightIcon
          aria-hidden
          className={cn("size-3 shrink-0 transition-transform", open && "rotate-90")}
        />
        <span className="min-w-0 truncate">{props.title}</span>
      </button>
      {/* Hidden, not unmounted: the card hides a section whose blocks render nothing. */}
      <div className={open ? undefined : "hidden"}>{props.children}</div>
    </>
  );
}
