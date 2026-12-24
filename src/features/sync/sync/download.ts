import { doc, getDocFromServer } from "firebase/firestore";
import { FirebaseError, getSignedInUser } from "@/lib/firebase";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import {
  getCurrentUserId,
  getLocalChangeGeneration,
  saveSyncedChangeGeneration,
  setCurrentUserId,
  setLocalDataUpdatedAt,
  migrateToUserStorage,
} from "@/lib/storage/core";
import { reloadAfterDownload } from "@/hooks/headerSyncReload";
import { getSyncErrorMessage } from "./errorMessage";
import { saveSyncDataToLocal, collectLocalSyncData } from "./localData";
import { setSyncStatus } from "./statusStore";
import { extractTimestamp, normalizeSyncTimestamp } from "./timestamp";
import { SYNC_TIMEOUT_MS } from "./constants";
import { withTimeout } from "@/lib/withTimeout";
import { saveSyncedContentHash } from "./syncedContentHash";
import type { SyncData, SyncStatus } from "./types";
import texts from "../locales/ja.json";

/**
 * Firestore からのダウンロード操作を実行する。
 * 同期ステータス管理・ページリロード・エラーハンドリングを含まない処理関数。
 * オフラインのときに手元の古い内容で成功しないよう、サーバーから読む。
 * 変更の検知のために購読中なので、切断に SDK が気付くまでは、最後に受け取ったサーバーの内容が返ることがある。
 * ダウンロード後はローカルとリモートが一致するため、hasRemoteChanges / hasLocalChanges は常に false。
 */
const performDownloadOperation = async (
  signal: AbortSignal,
): Promise<Partial<SyncStatus>> => {
  const user = await getSignedInUser();
  signal.throwIfAborted();
  setCurrentUserId(user.uid);
  migrateToUserStorage(user.uid);
  const firestore = getFirestoreInstance();
  const docRef = doc(firestore, "users", user.uid);
  const docSnap = await getDocFromServer(docRef);
  // 時間切れの後に届いたデータで、端末のデータを変えない
  signal.throwIfAborted();
  // 時間切れになったアップロードが送信待ちだと、サーバーに無い自分の内容が返る。
  // 同期済みと記録すると、ページを閉じたときに編集が失われたことに気付けない
  if (docSnap.metadata.hasPendingWrites) {
    throw new FirebaseError(texts.syncError.downloadFailed, "pending-writes");
  }

  if (!docSnap.exists()) {
    throw new FirebaseError(texts.syncError.noRemoteData, "no-remote-data");
  }

  const data = docSnap.data() as SyncData;
  const remoteLastModified = extractTimestamp(data.lastModified);
  // データを保存し、タイムスタンプ更新（イベント発火）は後回しにする
  saveSyncDataToLocal(data, { skipTimestampUpdate: true });
  // 保存した内容は同期済み。後の変更を含めないよう、保存の直後に記録する
  if (getCurrentUserId() === user.uid) {
    saveSyncedChangeGeneration(getLocalChangeGeneration());
  }
  // イベント発火前にハッシュを保存し、再計算時に正しい値が参照されるようにする
  saveSyncedContentHash(collectLocalSyncData());
  setLocalDataUpdatedAt(remoteLastModified);

  // 0 は「タイムスタンプなし」を意味するため null に正規化する
  const normalizedRemote = normalizeSyncTimestamp(remoteLastModified);

  return {
    isSyncing: false,
    lastSyncTime: Date.now(),
    localLastModified: normalizedRemote,
    remoteLastModified: normalizedRemote,
    hasRemoteChanges: false,
    hasLocalChanges: false,
    error: null,
  };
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
    setSyncStatus(status);

    if (shouldReload) {
      reloadAfterDownload();
    }
  } catch (error) {
    const errorMessage = getSyncErrorMessage(
      error,
      texts.syncError.downloadFailed,
    );
    setSyncStatus({ isSyncing: false, error: errorMessage });
    throw new FirebaseError(errorMessage, "download-failed");
  }
};
