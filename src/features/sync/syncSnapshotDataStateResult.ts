import type { Dispatch, SetStateAction } from "react";
import type { SyncSnapshotMeta } from "./sync";

type CreateSyncSnapshotDataStateResultArgs = {
  error: string | null;
  isLoading: boolean;
  loadSnapshots: () => Promise<void>;
  setSnapshots: Dispatch<SetStateAction<SyncSnapshotMeta[]>>;
  snapshots: SyncSnapshotMeta[];
};

export const createSyncSnapshotDataStateResult = ({
  error,
  isLoading,
  loadSnapshots,
  setSnapshots,
  snapshots,
}: CreateSyncSnapshotDataStateResultArgs) => ({
  error,
  isLoading,
  loadSnapshots,
  setSnapshots,
  snapshots,
});
