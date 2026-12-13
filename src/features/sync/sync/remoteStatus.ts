import {
  DIRTY_CHANGE_GENERATION,
  getLocalChangeGeneration,
  getSyncedChangeGeneration,
  saveSyncedChangeGeneration,
} from "@/lib/storage/core";
import { collectLocalSyncData, getLocalLastModified } from "./localData";
import { getSyncStatus, setSyncStatus } from "./statusStore";
import { computeContentHash, getSyncedContentHash } from "./syncedContentHash";

const normalizeTimestamp = (value: number): number | null => {
  return value > 0 ? value : null;
};

/** 更新時刻だけでローカルとリモートを比べる */
const compareTimestamps = (remoteLastModified: number) => {
  const normalizedLocal = normalizeTimestamp(getLocalLastModified());
  const normalizedRemote = normalizeTimestamp(remoteLastModified);

  return {
    localLastModified: normalizedLocal,
    remoteLastModified: normalizedRemote,
    hasRemoteChanges: Boolean(
      normalizedRemote &&
      (!normalizedLocal || normalizedRemote > normalizedLocal),
    ),
    isLocalNewer: Boolean(
      normalizedLocal &&
      (!normalizedRemote || normalizedLocal > normalizedRemote),
    ),
  };
};

/** タイムスタンプが新しくてもコンテンツが同期済みと同じなら未変更とみなす */
const differsFromSyncedContent = (): boolean => {
  const syncedHash = getSyncedContentHash();
  if (syncedHash === null) return true;

  return computeContentHash(collectLocalSyncData()) !== syncedHash;
};

export const setSyncStatusFromComparison = (
  remoteLastModified: number,
): void => {
  // 比較でデータを集めている間の変更を同期済みにしないよう、先に控える
  const generation = getLocalChangeGeneration();
  const { isLocalNewer, ...comparison } = compareTimestamps(remoteLastModified);
  const hasLocalChanges = isLocalNewer && differsFromSyncedContent();

  // 保存の経路はハッシュを計算しないので、ここでの結果を世代に残す
  if (isLocalNewer) {
    saveSyncedChangeGeneration(
      hasLocalChanges ? DIRTY_CHANGE_GENERATION : generation,
    );
  } else if (
    !comparison.hasRemoteChanges &&
    getSyncedChangeGeneration() === null
  ) {
    saveSyncedChangeGeneration(generation);
  }

  setSyncStatus({ ...comparison, hasLocalChanges });
};

/** ローカルの保存後の判定。全データのハッシュは計算せず、変更の世代を比べる */
export const refreshSyncStatusFromStoredRemote = (): void => {
  const currentStatus = getSyncStatus();
  const { isLocalNewer, ...comparison } = compareTimestamps(
    currentStatus.remoteLastModified ?? 0,
  );

  setSyncStatus({
    ...comparison,
    hasLocalChanges:
      isLocalNewer &&
      getSyncedChangeGeneration() !== getLocalChangeGeneration(),
  });
};
