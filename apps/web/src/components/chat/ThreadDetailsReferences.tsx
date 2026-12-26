// Fork-only: the thread's tickets, pull requests, docs, designs and other links, in one list.
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useAtomValue } from "@effect/atom-react";
import * as Atom from "effect/reactivity/Atom";
import {
  ChevronRightIcon,
  FileTextIcon,
  LinkIcon,
  PenToolIcon,
  TicketIcon,
  type LucideIcon,
} from "lucide-react";
import { useGT } from "gt-react";
import { useState } from "react";

import { cn } from "../../lib/utils";
import { useQuietThreadShell } from "../../state/entities";
import { environmentThreadDetails } from "../../state/threads";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { BRAND_LOGOS, referenceBrand } from "./referenceBrandLogos";
import { useSectionOpen } from "./ThreadDetailsCollapsible";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import { extractUrls, mergeReferences, type ThreadReferenceKind } from "./threadReferences.logic";

const ICONS: Record<ThreadReferenceKind, LucideIcon> = {
  ticket: TicketIcon,
  pullRequest: PullRequestGlyph.pullRequest,
  doc: FileTextIcon,
  design: PenToolIcon,
  link: LinkIcon,
};
const COLLAPSED_LIMIT = 6;
const NO_URLS: ReadonlyArray<string> = [];

// Each message is scanned once; the list is reused while its links stay the same, so streaming
// text does not re-render the card.
const urlsByMessage = new WeakMap<object, ReadonlyArray<string>>();
const mentionedUrlsAtomFamily = Atom.family((key: string) => {
  const [environmentId, threadId] = key.split("\u0000") as [string, string];
  const ref = { environmentId, threadId } as ScopedThreadRef;
  let previous: ReadonlyArray<string> = NO_URLS;
  return Atom.make((get) => {
    const urls: string[] = [];
    for (const { item } of get(environmentThreadDetails.visibleTurnItemsAtom(ref))) {
      if (item.type !== "user_message" && item.type !== "assistant_message") continue;
      if (item.type === "assistant_message" && item.status !== "completed") continue;
      let found = urlsByMessage.get(item);
      if (found === undefined) {
        found = extractUrls(item.text);
        urlsByMessage.set(item, found);
      }
      urls.push(...found);
    }
    if (urls.join("\n") !== previous.join("\n")) previous = urls;
    return previous;
  }).pipe(Atom.setIdleTTL(0), Atom.withLabel(`fork-thread-references:${key}`));
});

export function ThreadDetailsReferences({ threadRef }: { readonly threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const shell = useQuietThreadShell(threadRef);
  const mentioned = useAtomValue(
    mentionedUrlsAtomFamily(`${threadRef.environmentId}\u0000${threadRef.threadId}`),
  );
  const [open, toggle] = useSectionOpen("references", true);
  const [showAll, setShowAll] = useState(false);
  const references = mergeReferences(shell?.pullRequests ?? [], shell?.issues ?? [], mentioned);
  if (references.length === 0) return null;
  const shown = showAll ? references : references.slice(0, COLLAPSED_LIMIT);
  const hidden = references.length - shown.length;

  return (
    <ThreadDetailsSection
      headingId="thread-details-references-heading"
      title={gt`References`}
      showHeading={false}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? gt`Collapse references` : gt`Expand references`}
        onClick={toggle}
        // The section's own padding is pulled back, so a collapsed header lines up with the card's other rows.
        className={cn(
          "-mt-2 flex h-8 w-full min-w-0 items-center gap-1.5 px-2 text-left text-2xs font-medium text-muted-foreground select-none hover:text-foreground",
          open ? "mb-1" : "-mb-2.5",
        )}
      >
        <ChevronRightIcon
          aria-hidden
          className={cn("size-3 shrink-0 transition-transform", open && "rotate-90")}
        />
        <span className="min-w-0 flex-1 truncate">{gt`References`}</span>
        <span className="shrink-0 tabular-nums">{references.length}</span>
      </button>
      <ul className={cn("flex flex-col text-xs", !open && "hidden")}>
        {shown.map((reference) => {
          const Icon = ICONS[reference.kind];
          const brand = referenceBrand(reference.url);
          const logo = brand ? BRAND_LOGOS[brand] : null;
          return (
            <li key={reference.url}>
              <a
                href={reference.url}
                target="_blank"
                rel="noreferrer"
                className="flex min-w-0 items-center gap-2 rounded-md px-2.5 py-1 hover:bg-accent/50"
              >
                {logo ? (
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className={cn("size-3.5 shrink-0", !logo.color && "text-foreground/80")}
                    style={logo.color ? { color: logo.color } : undefined}
                  >
                    <path d={logo.path} />
                  </svg>
                ) : (
                  <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                )}
                <span
                  className={cn(
                    "text-foreground/90",
                    reference.detail ? "shrink-0" : "min-w-0 truncate",
                  )}
                >
                  {reference.label}
                </span>
                {reference.detail ? (
                  <span className="min-w-0 truncate text-muted-foreground">{reference.detail}</span>
                ) : null}
              </a>
            </li>
          );
        })}
        {hidden > 0 || showAll ? (
          <li>
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              className="px-2.5 py-1 text-2xs text-muted-foreground hover:text-foreground"
            >
              {showAll ? gt`Show fewer` : gt`Show ${{ hidden }} more`}
            </button>
          </li>
        ) : null}
      </ul>
    </ThreadDetailsSection>
  );
}
