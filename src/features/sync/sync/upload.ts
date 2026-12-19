import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { FirebaseError, getOrCreateUser } from "@/lib/firebase";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import {
  getCurrentUserId,
  getLocalChangeGeneration,
  getLocalDataUpdatedAt,
  saveSyncedChangeGeneration,
  setCurrentUserId,
  setLocalDataUpdatedAt,
  migrateToUserStorage,
} from "@/lib/storage/core";
import { collectLocalSyncData } from "./localData";
import { getDeviceId } from "./deviceId";
import { getSyncErrorMessage } from "./errorMessage";
import { saveSyncSnapshot } from "./snapshots";
import { setSyncStatus } from "./statusStore";
import { buildSyncUploadData, buildUploadSuccessStatus } from "./uploadState";
import { SYNC_TIMEOUT_MS } from "./constants";
import { withSyncTimeout } from "./withSyncTimeout";
import { saveSyncedContentHash } from "./syncedContentHash";
import {
  confirmLargeSyncUploadOrThrow,
  isSyncUploadCancelledError,
  type UploadToFirestoreOptions,
} from "./uploadSize";
import type { SyncData, SyncStatus } from "./types";
import texts from "../locales/ja.json";

type PreparedUpload = {
  userId: string;
  syncData: SyncData;
  localData: ReturnType<typeof collectLocalSyncData>;
  syncedAt: number;
  /** データを集める直前の変更の世代 */
  generation: string;
};

const prepareUploadData = async (): Promise<PreparedUpload> => {
  const user = await getOrCreateUser();
  setCurrentUserId(user.uid);
  migrateToUserStorage(user.uid);
  const syncedAt = Date.now();
  const generation = getLocalChangeGeneration();
  const localData = collectLocalSyncData();
  const syncData: SyncData = buildSyncUploadData({
    localData,
    lastModified: syncedAt,
    deviceId: getDeviceId(),
  });
  return { userId: user.uid, syncData, localData, syncedAt, generation };
};

/**
 * 送信に成功したデータをローカルの同期済みの記録に反映し、成功状態を返す。
 * 送信中に編集があった場合は更新時刻をリモートより新しく保ち、未同期のまま残す。
 */
const recordUploadSuccess = ({
  userId,
  syncData,
  localData,
  syncedAt,
  generation,
}: PreparedUpload): Partial<SyncStatus> => {
  // 切り替わっていたら、ローカルの記録と状態は別のユーザーのものなので書かない
  if (getCurrentUserId() !== userId) {
    return { isSyncing: false, error: null };
  }

  saveSyncedContentHash(localData);
  saveSyncedChangeGeneration(generation);
  const status = buildUploadSuccessStatus({
    syncedAt,
    lastSyncTime: Date.now(),
  });

  if (getLocalChangeGeneration() !== generation) {
    // 同じ時刻や時計の巻き戻りでも、各経路の「ローカルが新しい」判定に掛かるようにする
    const editedAt = Math.max(
      getLocalDataUpdatedAt(),
      syncData.lastModified + 1,
    );
    setLocalDataUpdatedAt(editedAt);
    return { ...status, localLastModified: editedAt, hasLocalChanges: true };
  }

  setLocalDataUpdatedAt(syncData.lastModified);
  return status;
};

/**
 * Firestore へのアップロード操作を実行する。
 * 同期ステータス管理・エラーハンドリング・サイズ確認を含まない書き込み処理。
 */
const performUploadOperation = async (
  prepared: PreparedUpload,
): Promise<Partial<SyncStatus>> => {
  const { userId, syncData } = prepared;
  const firestore = getFirestoreInstance();
  const docRef = doc(firestore, "users", userId);
  await setDoc(docRef, { ...syncData, updatedAt: serverTimestamp() });
  await saveSyncSnapshot(syncData);

  return recordUploadSuccess(prepared);
};

/**
 * Firestore へデータをアップロードする。
 * 同期ステータス管理・タイムアウト制御・エラーハンドリングを担当する。
 * サイズ警告はタイムアウト付き書き込みの外で行う。
 */
export const uploadToFirestore = async (
  options: UploadToFirestoreOptions = {},
): Promise<void> => {
  try {
    setSyncStatus({ error: null });

    const prepared = await prepareUploadData();
    if (options.warnOnLargePayload) {
      confirmLargeSyncUploadOrThrow(prepared.syncData);
    }

    setSyncStatus({ isSyncing: true, error: null });
    const status = await withSyncTimeout(
      () => performUploadOperation(prepared),
      SYNC_TIMEOUT_MS,
      texts.syncError.timeout,
    );
    setSyncStatus(status);
  } catch (error) {
    if (isSyncUploadCancelledError(error)) {
      setSyncStatus({ isSyncing: false, error: null });
      throw error;
    }
    const errorMessage = getSyncErrorMessage(
      error,
      texts.syncError.uploadFailed,
    );
    setSyncStatus({ isSyncing: false, error: errorMessage });
    throw new FirebaseError(errorMessage, "upload-failed");
  }
};
