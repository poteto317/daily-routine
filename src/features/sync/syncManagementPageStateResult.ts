import { pickFields } from "@/lib/pickFields";
import type { SyncSnapshotMeta } from "./sync";

type SyncManagementPageStateResultArgs = {
  activeSnapshotId: string | null;
  error: string | null;
  isLoading: boolean;
  loadSnapshots: () => Promise<void>;
  snapshots: SyncSnapshotMeta[];
  handleApply: (snapshotId: string) => Promise<boolean>;
  handleDelete: (snapshotId: string) => Promise<boolean>;
};

export const createSyncManagementPageStateResult = (
  args: SyncManagementPageStateResultArgs,
) =>
  pickFields(
    args,
    "activeSnapshotId",
    "error",
    "isLoading",
    "loadSnapshots",
    "snapshots",
    "handleApply",
    "handleDelete",
  );
