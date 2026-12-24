import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";
import type { SyncSnapshotMeta } from "./sync";

type CreateSyncSnapshotDataStateResultArgs = {
  error: string | null;
  isLoading: boolean;
  loadSnapshots: () => Promise<void>;
  setSnapshots: Dispatch<SetStateAction<SyncSnapshotMeta[]>>;
  snapshots: SyncSnapshotMeta[];
};

export const createSyncSnapshotDataStateResult = (
  args: CreateSyncSnapshotDataStateResultArgs,
) =>
  pickFields(
    args,
    "error",
    "isLoading",
    "loadSnapshots",
    "setSnapshots",
    "snapshots",
  );
