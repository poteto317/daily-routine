import { buildSyncSuccessStatus } from "./successStatus";
import { doc } from "firebase/firestore";
import { FirebaseError } from "@/lib/firebase";
import { assertRestoreUser, getRestoreUserId } from "./restoreUser";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import {
  getCurrentUserId,
  getLocalChangeGeneration,
  saveSyncedChangeGeneration,
  setLocalDataUpdatedAt,
  migrateToUserStorage,
} from "@/lib/storage/core";
import { reloadAfterDownload } from "@/hooks/headerSyncReload";
import {
  getLatestDailyHistoryCollectionRef,
  readMergedDailyHistory,
  readStoredMonthsOrThrow,
} from "./dailyHistoryRefs";
import { readLatestSyncDoc } from "./readLatestSyncDoc";
import { recordSyncFailure } from "./syncFailure";
import { saveSyncDataToLocal, collectLocalSyncData } from "./localData";
import { setSyncStatus } from "./statusStore";
import { extractTimestamp, normalizeSyncTimestamp } from "./timestamp";
import { SYNC_TIMEOUT_MS } from "./constants";
import { withTimeout } from "@/lib/withTimeout";
import { saveSyncedContentHash } from "./syncedContentHash";
import type { SyncData, SyncStatus } from "./types";
import texts from "../locales/ja.json";

const hydrateLatestDailyHistory = async (
  userId: string,
  raw: Partial<SyncData> & { dailyHistoryMonths?: unknown },
  signal: AbortSignal,
): Promise<Partial<SyncData>> => {
  const parsedMonths = readStoredMonthsOrThrow(raw.dailyHistoryMonths);
  if (parsedMonths.kind !== "valid") return raw;
  const dailyHistory = await readMergedDailyHistory(
    getLatestDailyHistoryCollectionRef(userId),
    parsedMonths.months,
    { signal },
  );
  return { ...raw, dailyHistory };
};

/**
 * Firestore からのダウンロード操作を実行する。
 * 同期ステータス管理・ページリロード・エラーハンドリングを含まない処理関数。
 * オフラインのときに手元の古い内容で成功しないよう、サーバーから読む。
 * 変更の検知のために購読中なので、切断に SDK が気付くまでは、最後に受け取ったサーバーの内容が返ることがある。
 * ダウンロード後はローカルとリモートが一致するため、hasRemoteChanges / hasLocalChanges は常に false。
 */
const performDownloadOperation = async (
  signal: AbortSignal,
): Promise<Partial<SyncStatus> | null> => {
  const userId = await getRestoreUserId(signal);
  signal.throwIfAborted();
  assertRestoreUser(userId);
  migrateToUserStorage(userId);
  const firestore = getFirestoreInstance();
  const docRef = doc(firestore, "users", userId);
  const docSnap = await readLatestSyncDoc(docRef, userId, signal);
  // users/{uid} を待ち行列に入る書き込みで変えると、サーバーに無い自分の内容が返る（今はその経路は無く、足したときの備え）。
  // 同期済みと記録すると、ページを閉じたときに編集が失われたことに気付けない
  if (docSnap.metadata.hasPendingWrites) {
    throw new FirebaseError(texts.syncError.downloadFailed, "pending-writes");
  }

  if (!docSnap.exists()) {
    throw new FirebaseError(texts.syncError.noRemoteData, "no-remote-data");
  }

  assertRestoreUser(userId);
  const raw = docSnap.data() as Partial<SyncData> & {
    dailyHistoryMonths?: unknown;
  };
  const data = await hydrateLatestDailyHistory(userId, raw, signal);
  assertRestoreUser(userId);

  const remoteLastModified = extractTimestamp(data.lastModified);
  // データを保存し、タイムスタンプ更新（イベント発火）は後回しにする
  try {
    saveSyncDataToLocal(data, { skipTimestampUpdate: true });
  } catch (error) {
    // 保存通知中の利用者変更で復元が取り消されたら、切り替え先に結果を反映しない。
    if (getCurrentUserId() !== userId) return null;
    throw error;
  }
  // 保存した内容は同期済み。後の変更を含めないよう、保存の直後に記録する
  if (getCurrentUserId() !== userId) return null;
  saveSyncedChangeGeneration(getLocalChangeGeneration());
  // イベント発火前にハッシュを保存し、再計算時に正しい値が参照されるようにする
  saveSyncedContentHash(collectLocalSyncData());
  setLocalDataUpdatedAt(remoteLastModified);

  // 0 は「タイムスタンプなし」を意味するため null に正規化する
  const normalizedRemote = normalizeSyncTimestamp(remoteLastModified);

  return buildSyncSuccessStatus({
    lastSyncTime: Date.now(),
    localLastModified: normalizedRemote,
    remoteLastModified: normalizedRemote,
  });
};

/**
 * Firestore からデータをダウンロードする。
 * 同期ステータス管理・タイムアウト制御・エラーハンドリング・ページリロードを担当する。
 */
export const downloadFromFirestore = async (options?: {
  reload?: boolean;
}): Promise<void> => {
  const shouldReload = options?.reload ?? true;

  try {
    setSyncStatus({ isSyncing: true, error: null });

    const status = await withTimeout(
      performDownloadOperation,
      SYNC_TIMEOUT_MS,
      texts.syncError.timeout,
    );
    if (!status) {
      setSyncStatus({ isSyncing: false });
      return;
    }
    setSyncStatus(status);

    if (shouldReload) {
      reloadAfterDownload();
    }
  } catch (error) {
    throw recordSyncFailure(
      error,
      texts.syncError.downloadFailed,
      "download-failed",
    );
  }
};
