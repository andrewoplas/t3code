// Fork-only. The browser can't clear Portfolio items or move Jira tickets itself, so it leaves a
// request file that Portfolio Bar, the menu bar app, picks up and carries out.
import { executeAtomQuery, runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts";

import { randomUUID } from "../../lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { projectEnvironment } from "../../state/projects";
import type { PortfolioFlag } from "./portfolioGlance.logic";

export interface PortfolioInbox {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
}

// Portfolio Bar drops moves older than two minutes, so waiting any longer can't succeed.
const ANSWER_TRIES = 60;
const ANSWER_INTERVAL_MS = 2_000;

async function send(inbox: PortfolioInbox, request: Record<string, string>) {
  const name = `${randomUUID()}.json`;
  const written = await runAtomCommand(
    appAtomRegistry,
    projectEnvironment.writeFile,
    {
      environmentId: inbox.environmentId,
      input: {
        cwd: inbox.cwd,
        relativePath: `.portfolio/requests/${name}`,
        contents: JSON.stringify(request),
      },
    },
    { label: "Send Portfolio request", reportFailure: false },
  );
  return written._tag === "Success" ? name : null;
}

/** Hides an item for good, as the menu bar app does. Resolves false when the request wasn't saved. */
export async function requestClear(inbox: PortfolioInbox, id: string): Promise<boolean> {
  return (await send(inbox, { action: "dismiss", id })) !== null;
}

/** Moves a ticket to its recommended status. Resolves true once Jira shows the new status. */
export async function requestMove(
  inbox: PortfolioInbox,
  flag: PortfolioFlag,
  target: string,
): Promise<boolean> {
  const name = await send(inbox, {
    action: "move",
    key: flag.key,
    project: flag.project,
    target,
  });
  if (name === null) return false;
  for (let tries = 0; tries < ANSWER_TRIES; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, ANSWER_INTERVAL_MS));
    const answer = await executeAtomQuery(
      appAtomRegistry,
      projectEnvironment.readFile({
        environmentId: inbox.environmentId,
        input: { cwd: inbox.cwd, relativePath: `.portfolio/results/${name}`, allowMissing: true },
      }),
      { label: "Read Portfolio answer", reportFailure: false, refresh: true },
    );
    if (answer._tag === "Success" && answer.value.exists !== false) {
      return answer.value.contents.includes("true");
    }
  }
  return false;
}
