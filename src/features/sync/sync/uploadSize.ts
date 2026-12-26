import { SYNC_UPLOAD_WARN_BYTES } from "./constants";
import { splitDailyHistoryFromPayload } from "./dailyHistoryFormat";
import type { SyncData } from "./types";
import texts from "../locales/ja.json";

class SyncUploadCancelledError extends Error {
  readonly code = "upload-cancelled";

  constructor(message = texts.syncError.uploadCancelled) {
    super(message);
    this.name = "SyncUploadCancelledError";
  }
}

export const isSyncUploadCancelledError = (
  error: unknown,
): error is SyncUploadCancelledError =>
  typeof error === "object" &&
  error !== null &&
  (error as { code?: string }).code === "upload-cancelled";

const utf8ByteLength = (text: string): number => {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text).byteLength;
  }
  return new Blob([text]).size;
};

const measureSyncUploadBytes = (syncData: SyncData): number => {
  if (syncData.dailyHistory === undefined) {
    return utf8ByteLength(JSON.stringify(syncData));
  }
  const { basePayload, monthEntries, months } =
    splitDailyHistoryFromPayload(syncData);
  const baseDoc = { ...basePayload, dailyHistoryMonths: months };
  let maxBytes = utf8ByteLength(JSON.stringify(baseDoc));
  for (const entries of monthEntries.values()) {
    const monthBytes = utf8ByteLength(JSON.stringify({ entries }));
    if (monthBytes > maxBytes) {
      maxBytes = monthBytes;
    }
  }
  return maxBytes;
};

const shouldWarnLargeSyncUpload = (byteLength: number): boolean =>
  byteLength >= SYNC_UPLOAD_WARN_BYTES;

/**
 * 手動アップロード向け。閾値以上なら confirm し、拒否時はキャンセル例外を投げる。
 * Firestore 書き込み・タイムアウトの外で呼ぶ。
 */
export const confirmLargeSyncUploadOrThrow = (syncData: SyncData): void => {
  const bytes = measureSyncUploadBytes(syncData);
  if (!shouldWarnLargeSyncUpload(bytes)) return;
  // confirm できない環境では書き込まずキャンセル扱い（黙って超過送信しない）
  if (typeof window === "undefined" || !window.confirm(texts.syncError.uploadSizeWarn)) {
    throw new SyncUploadCancelledError();
  }
};

export type UploadToFirestoreOptions = {
  /** 手動アップロードのみ true。自動同期では付けない */
  warnOnLargePayload?: boolean;
};
