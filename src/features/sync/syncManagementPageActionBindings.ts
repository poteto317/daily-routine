import type { SyncSnapshotMeta } from "./sync";

type SetSnapshots = React.Dispatch<React.SetStateAction<SyncSnapshotMeta[]>>;

type SyncManagementPageActionBindingsArgs = {
  setSnapshots: SetSnapshots;
};

export const createSyncManagementPageActionBindings = ({
  setSnapshots,
}: SyncManagementPageActionBindingsArgs) => {
  return {
    setSnapshots,
  };
};
