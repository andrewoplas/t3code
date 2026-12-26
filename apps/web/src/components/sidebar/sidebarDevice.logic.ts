// Fork-only. Narrows the sidebar to one device. The sidebar already scopes threads by a set of
// `<environment>:<project>` keys, so a device is one more limit on that set.
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

type ProjectLocation = { readonly environmentId: EnvironmentId; readonly id: string };
type ThreadLocation = Pick<EnvironmentThreadShell, "environmentId" | "projectId">;
type ThreadAttention = Pick<
  EnvironmentThreadShell,
  "environmentId" | "hasPendingApprovals" | "hasPendingUserInput" | "archivedAt"
>;

const withoutOwner = (label: string) => label.replace(/^\S+(?:'|’)s\s+(?=\S)/u, "");
const withoutModel = (label: string) =>
  label.replace(/(?<=\S)\s+(?:Pro|Air|Desktop|Laptop|PC)$/iu, "");

/**
 * Names that fit a narrow tab: "Andrew's MacBook Pro" reads "MacBook". A name two devices would
 * share keeps more of its label.
 */
export function deviceTabNames(
  labels: ReadonlyMap<EnvironmentId, string>,
): ReadonlyMap<EnvironmentId, string> {
  const forms = [(label: string) => withoutModel(withoutOwner(label)), withoutOwner];
  return new Map(
    [...labels].map(([environmentId, label]) => {
      const form = forms.find(
        (shorten) =>
          [...labels.values()].filter((other) => shorten(other) === shorten(label)).length === 1,
      );
      return [environmentId, form ? form(label) : label] as const;
    }),
  );
}

/**
 * The project keys the list keeps: the chosen projects (null: all of them) that are on `device`.
 * Threads add their own project, since one can outlive its project.
 */
export function deviceProjectKeys(input: {
  readonly device: EnvironmentId | null;
  readonly chosen: ReadonlySet<string> | null;
  readonly projects: ReadonlyArray<ProjectLocation>;
  readonly threads: ReadonlyArray<ThreadLocation>;
}): ReadonlySet<string> | null {
  const { device, chosen } = input;
  if (device === null) return chosen;
  if (chosen !== null) {
    return new Set([...chosen].filter((key) => key.startsWith(`${device}:`)));
  }
  const keys = new Set<string>();
  for (const project of input.projects) {
    if (project.environmentId === device) keys.add(`${device}:${project.id}`);
  }
  for (const thread of input.threads) {
    if (thread.environmentId === device) keys.add(`${device}:${thread.projectId}`);
  }
  return keys;
}

/**
 * The device name a thread's row shows. With one device connected, its own threads need none; a
 * thread left from a disconnected device keeps its name, since that is the odd one out.
 */
export function rowDeviceLabel(
  labels: ReadonlyMap<EnvironmentId, string>,
  connected: ReadonlyMap<EnvironmentId, string>,
  environmentId: EnvironmentId,
): string | null {
  if (connected.size === 1 && connected.has(environmentId)) return null;
  return labels.get(environmentId) ?? null;
}

/** Devices with a thread waiting for an approval or an answer. */
export function devicesWaiting(
  threads: ReadonlyArray<ThreadAttention>,
): ReadonlySet<EnvironmentId> {
  const waiting = new Set<EnvironmentId>();
  for (const thread of threads) {
    if (thread.archivedAt == null && (thread.hasPendingApprovals || thread.hasPendingUserInput)) {
      waiting.add(thread.environmentId);
    }
  }
  return waiting;
}
