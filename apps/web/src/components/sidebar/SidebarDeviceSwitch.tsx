// Fork-only: All / one-device tabs above the thread list, shown once a second device is connected.
import { EnvironmentId } from "@t3tools/contracts";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useEnvironmentMachines } from "../../state/environments";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { deviceProjectKeys, devicesWaiting, deviceTabNames } from "./sidebarDevice.logic";

const ALL_DEVICES = "all";
const StoredDevice = Schema.NullOr(EnvironmentId);

/** The picked device, remembered in this browser, and the project keys it leaves in the list. */
export function useSidebarDevice(input: {
  readonly labels: ReadonlyMap<EnvironmentId, string>;
  readonly chosen: ReadonlySet<string> | null;
  readonly projects: ReadonlyArray<{ readonly environmentId: EnvironmentId; readonly id: string }>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
}) {
  const { labels, chosen, projects, threads } = input;
  const [stored, setDevice] = useLocalStorage("t3code:fork:sidebar-device", null, StoredDevice);
  // A device that is gone, or the only one left, reads as all devices and returns with it.
  const device = stored !== null && labels.size > 1 && labels.has(stored) ? stored : null;
  const projectKeys = deviceProjectKeys({ device, chosen, projects, threads });
  return { device, setDevice, projectKeys };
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
