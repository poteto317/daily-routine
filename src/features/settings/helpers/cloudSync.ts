import texts from "../locales/ja.json";
import { type SyncStatus } from "@/features/sync";

type SyncActionKind = "upload" | "download";

type SyncActionViewModel = {
  kind: SyncActionKind;
  label: string;
};

export const SYNC_ACTIONS: SyncActionViewModel[] = [
  { kind: "upload", label: texts.cloudSync.actions.upload },
  { kind: "download", label: texts.cloudSync.actions.download },
];

export const getSyncingStatusLabel = (isSyncing: boolean): string | null => {
  return isSyncing ? texts.cloudSync.syncingLabel : null;
};

export const getFormattedLastSyncTime = (
  lastSyncTime: SyncStatus["lastSyncTime"],
): string | null => {
  if (!lastSyncTime) {
    return null;
  }

  return new Date(lastSyncTime).toLocaleString("ja-JP");
};

export const getSyncActionButtonClassName = (
  actionKind: SyncActionKind,
  isSyncing: boolean,
): string => {
  const baseClassName = "px-4 py-3 rounded-lg font-medium transition-colors";

  if (isSyncing) {
    return `${baseClassName} bg-gray-300 text-gray-500 cursor-not-allowed`;
  }

  if (actionKind === "upload") {
    return `${baseClassName} bg-green-600 text-white hover:bg-green-700 shadow-md hover:shadow-lg`;
  }

  return `${baseClassName} bg-purple-600 text-white hover:bg-purple-700 shadow-md hover:shadow-lg`;
};

export const CLOUD_SYNC_MESSAGES = { ...texts.cloudSync.messages } as const;
