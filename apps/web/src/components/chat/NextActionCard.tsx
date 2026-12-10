// Fork-only: draws an agent's "💡 Next (owner)" blockquote as a glowing banner, with its reply
// keywords as buttons on the thread's latest reply.
import { LightbulbIcon } from "lucide-react";
import { useGT } from "gt-react";
import { use, useState, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import type { NextAction } from "./nextAction.logic";
import { NextActionContext } from "./nextActionContext";

// A 1px gradient frame: accent into a fade, ending in a cool green. Someone else's step stays grey.
const GLOW =
  "linear-gradient(120deg, var(--primary), color-mix(in srgb, var(--primary) 20%, transparent) 55%, color-mix(in srgb, var(--success) 70%, transparent))";
const QUIET = "var(--border)";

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
      className="my-3 rounded-lg p-px"
      style={{ background: forYou ? GLOW : QUIET }}
    >
      <div className="rounded-md bg-background px-3.5 py-3">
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
        <div className="mt-1.5 [&>:first-child]:mt-0 [&>:is(h1,h2,h3,h4,h5,h6)]:hidden [&>:last-child]:mb-0 [&_p]:my-1">
          {children}
        </div>
        {target && next.keywords.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5" data-thread-find-ignore="true">
            {next.keywords.map((keyword) => (
              // The recommended reply gets a soft halo; the wrapper carries it, as Button owns its look.
              <span
                key={keyword.text}
                className={cn("rounded-md", keyword.recommended && "ring-3 ring-primary/22")}
              >
                <Button
                  size="xs"
                  variant={keyword.recommended ? "default" : "outline"}
                  disabled={sending !== null}
                  aria-label={gt`Reply ${{ keyword: keyword.text }}`}
                  onClick={() => send(keyword.text)}
                >
                  {keyword.text}
                </Button>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
