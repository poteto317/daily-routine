import texts from "../locales/ja.json";
import { normalizeSyncTimestamp } from "./timestamp";
import {
  DIRTY_CHANGE_GENERATION,
  getLocalChangeGeneration,
  getSyncedChangeGeneration,
  saveSyncedChangeGeneration,
} from "@/lib/storage/core";
import { collectLocalSyncData, getLocalLastModified } from "./localData";
import { getSyncStatus, setSyncStatus } from "./statusStore";
import { computeContentHash, getSyncedContentHash } from "./syncedContentHash";

/** 更新時刻だけでローカルとリモートを比べる */
const compareTimestamps = (
  normalizedLocal: number | null,
  normalizedRemote: number | null,
) => {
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

type ComparisonMode = "content" | "generation";
const readError = texts.syncError.localReadFailed;

// 判定材料が読めなければ未同期のままにして、他の監視先には通知を続ける。
function readComparison(
  remoteLastModified: number | null,
  mode: ComparisonMode,
  retryRead: boolean,
) {
  try {
    // 比較の途中で起きた更新を同期済みにしないよう、収集前の世代を使う。
    const generation = getLocalChangeGeneration();
    const { isLocalNewer, ...times } = compareTimestamps(
      normalizeSyncTimestamp(getLocalLastModified()),
      remoteLastModified,
    );
    const syncedHash =
      mode === "content" && isLocalNewer ? getSyncedContentHash() : null;
    // 更新時刻が読めても本体の復旧は確かめられない。前回失敗時のみ再読込する。
    const recovered = retryRead ? collectLocalSyncData() : undefined;
    const hasLocalChanges =
      isLocalNewer &&
      (mode === "generation"
        ? getSyncedChangeGeneration() !== generation
        : syncedHash === null ||
          computeContentHash(recovered ?? collectLocalSyncData()) !==
            syncedHash);
    return { generation, isLocalNewer, status: { ...times, hasLocalChanges } };
  } catch {
    return null;
  }
}

function compareAndUpdate(
  receivedTime: number,
  mode: ComparisonMode,
  error: string | null,
) {
  const remoteLastModified = normalizeSyncTimestamp(receivedTime);
  const retryRead = error === readError;
  const result = readComparison(remoteLastModified, mode, retryRead);
  if (!result) {
    setSyncStatus({
      remoteLastModified,
      hasLocalChanges: true,
      error: readError,
    });
    return;
  }
  const { generation, isLocalNewer, status } = result;
  if (mode === "content") {
    if (isLocalNewer) {
      saveSyncedChangeGeneration(
        status.hasLocalChanges ? DIRTY_CHANGE_GENERATION : generation,
      );
    } else if (
      !status.hasRemoteChanges &&
      getSyncedChangeGeneration() === null
    ) {
      saveSyncedChangeGeneration(generation);
    }
  }
  setSyncStatus(retryRead ? { ...status, error: null } : status);
}

export const setSyncStatusFromComparison = (
  remoteLastModified: number,
): void => {
  compareAndUpdate(remoteLastModified, "content", getSyncStatus().error);
};

/** ローカルの保存後は全データのハッシュを計算せず、変更の世代を比べる。 */
export const refreshSyncStatusFromStoredRemote = (): void => {
  const current = getSyncStatus();
  compareAndUpdate(
    current.remoteLastModified ?? 0,
    "generation",
    current.error,
  );
};
