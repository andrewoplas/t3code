// Fork-only: draws an agent's "💡 Next (owner)" blockquote as a card, with its reply keywords as
// buttons on the thread's latest reply.
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { Atom } from "effect/reactivity";
import { useGT } from "gt-react";
import { createContext, use, useState, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { environmentThreadDetails } from "../../state/threads";
import { Button } from "../ui/button";
import type { NextAction } from "./nextAction.logic";

interface NextActionTarget {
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

export function NextActionCard({
  next,
  children,
}: {
  readonly next: NextAction;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const target = use(NextActionContext);
  const [sending, setSending] = useState<string | null>(null);
  const forYou = next.owner === null || /^(you|drew)$/i.test(next.owner);
  const send = (text: string) => {
    if (!target || sending) return;
    setSending(text);
    const done = () => setSending(null);
    target.send(text).then(done, done);
  };

  return (
    <div
      role="note"
      data-next-action=""
      className={cn(
        "my-2 rounded-lg border px-3 py-2 [&>:first-child]:mt-0 [&>:last-child]:mb-0",
        forYou
          ? "border-primary/40 bg-primary/8 [&_:is(h1,h2,h3,h4,h5,h6)]:text-primary"
          : "border-border bg-muted/40",
      )}
    >
      {children}
      {target && next.keywords.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5" data-thread-find-ignore="true">
          {next.keywords.map((keyword) => (
            <Button
              key={keyword.text}
              size="xs"
              variant={keyword.recommended ? "default" : "outline"}
              disabled={sending !== null}
              aria-label={gt`Reply ${{ keyword: keyword.text }}`}
              onClick={() => send(keyword.text)}
            >
              {keyword.text}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
