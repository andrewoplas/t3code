// Fork-only: All / one-device tabs above the thread list, shown while two or more devices are connected.
import { useAtomValue } from "@effect/atom-react";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import * as Atom from "effect/reactivity/Atom";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import { useEffect, useState } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useConnectedEnvironmentIds, useEnvironmentMachines } from "../../state/environments";
import { environmentSummaries } from "../../state/presentation";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { deviceProjectKeys, devicesWaiting, deviceTabNames } from "./sidebarDevice.logic";

const ALL_DEVICES = "all";
const StoredDevice = Schema.NullOr(EnvironmentId);
/** How long a dropped device keeps its tab while it reconnects. */
const RECONNECT_GRACE_MS = 15_000;

// A string, so the sidebar renders only when the set changes. Turned-off devices are never in it.
const reconnectingIdsAtom = Atom.make((get) =>
  get(environmentSummaries.environmentsAtom)
    .filter(
      (environment) =>
        environment.isEnabled &&
        (environment.connectionState === "reconnecting" ||
          environment.connectionState === "connecting"),
    )
    .map((environment) => environment.environmentId)
    .join("\n"),
).pipe(Atom.withLabel("fork-reconnecting-devices"));

/** Connected devices, with one that just dropped kept for a moment so a blip moves nothing. */
function useSidebarDevices(
  labels: ReadonlyMap<EnvironmentId, string>,
): ReadonlyMap<EnvironmentId, string> {
  const connected = useConnectedEnvironmentIds();
  const reconnecting = useAtomValue(reconnectingIdsAtom).split("\n");
  const [recent, setRecent] = useState(connected);
  if (connected.some((id) => !recent.includes(id))) {
    setRecent([...new Set([...recent, ...connected])]);
  }
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a timer ends the grace period of devices that dropped
  useEffect(() => {
    const timer = window.setTimeout(() => setRecent(connected), RECONNECT_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [connected]);
  return new Map(
    [...labels].filter(
      ([id]) => connected.includes(id) || (recent.includes(id) && reconnecting.includes(id)),
    ),
  );
}

/** The picked device, remembered in this browser, and the project keys it leaves in the list. */
export function useSidebarDevice(input: {
  readonly labels: ReadonlyMap<EnvironmentId, string>;
  readonly chosen: ReadonlySet<string> | null;
  readonly projects: ReadonlyArray<{ readonly environmentId: EnvironmentId; readonly id: string }>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
}) {
  const { chosen, projects, threads } = input;
  const devices = useSidebarDevices(input.labels);
  const [stored, setDevice] = useLocalStorage("t3code:fork:sidebar-device", null, StoredDevice);
  // A device that disconnects, or the only one left, reads as all devices and returns with it.
  const device = stored !== null && devices.size > 1 && devices.has(stored) ? stored : null;
  const projectKeys = deviceProjectKeys({ device, chosen, projects, threads });
  return { devices, device, setDevice, projectKeys };
}

export function SidebarDeviceSwitch(props: {
  readonly labels: ReadonlyMap<EnvironmentId, string>;
  readonly device: EnvironmentId | null;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly onChange: (device: EnvironmentId | null) => void;
}) {
  const gt = useGT();
  const machines = useEnvironmentMachines();
  if (props.labels.size < 2) return null;
  const waiting = devicesWaiting(props.threads);
  const names = deviceTabNames(props.labels);
  return (
    <div className="px-2 pt-1 pb-1.5">
      <ToggleGroup
        aria-label={gt`Show threads from`}
        variant="segmented"
        className="w-full"
        value={[props.device ?? ALL_DEVICES]}
        onValueChange={(next) => {
          const value = next[0];
          // Pressing the active tab again reports no value; one tab always stays on.
          if (value === undefined) return;
          props.onChange(value === ALL_DEVICES ? null : EnvironmentId.make(value));
        }}
      >
        <ToggleGroupItem value={ALL_DEVICES} className="shrink-0">
          <T context="sidebar device filter">All</T>
        </ToggleGroupItem>
        {[...props.labels].map(([environmentId, label]) => (
          <ToggleGroupItem
            key={environmentId}
            value={environmentId}
            className="flex-1"
            aria-label={
              waiting.has(environmentId) ? gt`${{ device: label }}, waiting for you` : label
            }
          >
            <EnvironmentMachineIcon
              kind={machines.get(environmentId) ?? "server"}
              aria-hidden
              className="size-3.5 shrink-0"
            />
            <span className="min-w-0 truncate">{names.get(environmentId)}</span>
            {waiting.has(environmentId) ? (
              <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-warning" />
            ) : null}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
