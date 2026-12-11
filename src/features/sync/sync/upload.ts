import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import {
  FirebaseError,
  getFirestoreInstance,
  getOrCreateUser,
} from "@/lib/firebase";
import {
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
};

const prepareUploadData = async (): Promise<PreparedUpload> => {
  const user = await getOrCreateUser();
  setCurrentUserId(user.uid);
  migrateToUserStorage(user.uid);
  const syncedAt = Date.now();
  const localData = collectLocalSyncData();
  const syncData: SyncData = buildSyncUploadData({
    localData,
    lastModified: syncedAt,
    deviceId: getDeviceId(),
  });
  return { userId: user.uid, syncData, localData, syncedAt };
};

/**
 * Firestore へのアップロード操作を実行する。
 * 同期ステータス管理・エラーハンドリング・サイズ確認を含まない書き込み処理。
 */
const performUploadOperation = async ({
  userId,
  syncData,
  localData,
  syncedAt,
}: PreparedUpload): Promise<Partial<SyncStatus>> => {
  const firestore = getFirestoreInstance();
  const docRef = doc(firestore, "users", userId);
  await setDoc(docRef, { ...syncData, updatedAt: serverTimestamp() });
  await saveSyncSnapshot(syncData);
  saveSyncedContentHash(localData);
  setLocalDataUpdatedAt(syncData.lastModified);

  return buildUploadSuccessStatus({ syncedAt, lastSyncTime: Date.now() });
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
