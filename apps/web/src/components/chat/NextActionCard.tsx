// Fork-only: draws an agent's "💡 Next (owner)" blockquote as a slim callout, with its reply
// keywords as buttons on the thread's latest reply.
import { LightbulbIcon } from "lucide-react";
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
        "my-3 rounded-e-md border-s-2 py-2 ps-3 pe-3",
        forYou ? "border-primary bg-primary/6" : "border-muted-foreground/40 bg-muted/30",
      )}
    >
      <div
        data-thread-find-ignore="true"
        className={cn(
          "flex items-center gap-1.5 text-xs font-medium",
          forYou ? "text-primary" : "text-muted-foreground",
        )}
      >
        <LightbulbIcon aria-hidden className="size-3.5 shrink-0" />
        <span>{gt`Next`}</span>
        {next.owner ? (
          <span
            className={cn(
              "rounded-full px-1.5 py-px text-2xs font-medium",
              forYou ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
            )}
          >
            {next.owner}
          </span>
        ) : null}
      </div>
      {/* The agent's own "💡 Next (owner)" heading is replaced by the header row above. */}
      <div className="mt-1 [&>:first-child]:mt-0 [&>:is(h1,h2,h3,h4,h5,h6)]:hidden [&>:last-child]:mb-0 [&_p]:my-1">
        {children}
      </div>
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
