// Fork-only. The browser can't clear Portfolio items, move Jira tickets or list dev servers itself,
// so it leaves a request file that Portfolio Bar, the menu bar app, picks up, carries out and answers.
import { executeAtomQuery, runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

import { randomUUID } from "../../lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { projectEnvironment } from "../../state/projects";
import type { PortfolioRequest } from "./portfolioGlance.logic";

export interface PortfolioInbox {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
}

const ANSWER_INTERVAL_MS = 500;

export const pause = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export async function readHostFile(
  environmentId: EnvironmentId,
  path: string,
  cwd = "/",
): Promise<string | null> {
  const result = await executeAtomQuery(
    appAtomRegistry,
    projectEnvironment.readFile({
      environmentId,
      input: { cwd, relativePath: path, allowMissing: true },
    }),
    { label: "Read Portfolio file", reportFailure: false, refresh: true },
  );
  if (result._tag === "Failure" || result.value.exists === false || result.value.truncated) {
    return null;
  }
  return result.value.contents;
}

/** Leaves the request, and resolves with its name or null when it couldn't be saved. */
export async function sendRequest(
  inbox: PortfolioInbox,
  request: PortfolioRequest,
): Promise<string | null> {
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

/** Leaves the request and waits for Portfolio Bar's answer. Null when none comes in time. */
export async function askPortfolio(
  inbox: PortfolioInbox,
  request: PortfolioRequest,
  seconds: number,
): Promise<unknown> {
  const name = await sendRequest(inbox, request);
  if (name === null) return null;
  for (let waited = 0; waited < seconds * 1000; waited += ANSWER_INTERVAL_MS) {
    await pause(ANSWER_INTERVAL_MS);
    const answer = await readHostFile(inbox.environmentId, `.portfolio/results/${name}`, inbox.cwd);
    if (answer !== null) return JSON.parse(answer);
  }
  return null;
}
