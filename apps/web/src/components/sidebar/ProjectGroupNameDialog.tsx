// Fork-only: names a new project group on the rail, or renames one.
import { T, useGT } from "gt-react";
import { useState } from "react";

import { Button } from "../ui/button";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { PROJECT_GROUP_NAME_LENGTH } from "./projectGroups.logic";

export function ProjectGroupNameDialog(props: {
  /** The current name when renaming; empty for a new group. */
  readonly name: string;
  readonly onSave: (name: string) => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const [name, setName] = useState(props.name);
  const trimmed = name.trim();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <DialogPopup className="sm:max-w-sm">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (trimmed === "") return;
            props.onSave(trimmed);
            props.onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {props.name === "" ? gt`New project group` : gt`Rename group`}
            </DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <Input
              autoFocus
              onFocus={(event) => event.currentTarget.select()}
              aria-label={gt`Group name`}
              placeholder={gt`Personal`}
              maxLength={PROJECT_GROUP_NAME_LENGTH}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={props.onClose}>
              <T>Cancel</T>
            </Button>
            <Button type="submit" disabled={trimmed === ""}>
              <T>Save</T>
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
