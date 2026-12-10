// Fork-only: draws an agent's "💡 Next (owner)" blockquote as a card, with its reply keywords as
// buttons on the thread's latest reply.
import { useGT } from "gt-react";
import { use, useState, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import type { NextAction } from "./nextAction.logic";
import { NextActionContext } from "./nextActionContext";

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
