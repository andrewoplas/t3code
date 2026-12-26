// Fork-only: which reply may show Next buttons, and how they send. Kept apart from the card so
// the card's file exports only components and keeps Fast Refresh.
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useAtomValue } from "@effect/atom-react";
import * as Atom from "effect/reactivity/Atom";
import { createContext } from "react";

import { environmentThreadDetails } from "../../state/threads";

export interface NextActionTarget {
  readonly send: (text: string) => Promise<void>;
}

/** Set only around the latest reply, so older Next cards show no buttons. */
export const NextActionContext = createContext<NextActionTarget | null>(null);

// The thread's last message, when it is a finished reply: a newer message from you hides buttons.
const latestReplyAtomFamily = Atom.family((key: string) => {
  const [environmentId, threadId] = key.split("\u0000") as [string, string];
  const ref = { environmentId, threadId } as ScopedThreadRef;
  return Atom.make((get) => {
    const items = get(environmentThreadDetails.quietVisibleTurnItemsAtom(ref));
    for (let index = items.length - 1; index >= 0; index--) {
      const item = items[index]!.item;
      if (item.type === "user_message") return null;
      if (item.type === "assistant_message") return item.status === "completed" ? item.id : null;
    }
    return null;
  }).pipe(Atom.setIdleTTL(0), Atom.withLabel(`fork-latest-reply:${key}`));
});
const NO_REPLY = Atom.make<string | null>(null);

export function useIsLatestReply(threadRef: ScopedThreadRef | null, itemId: string | undefined) {
  const latest = useAtomValue(
    threadRef
      ? latestReplyAtomFamily(`${threadRef.environmentId}\u0000${threadRef.threadId}`)
      : NO_REPLY,
  );
  return itemId !== undefined && latest === itemId;
}
