import { SYNC_UPLOAD_WARN_BYTES } from "./constants";
import type { SyncData } from "./types";
import texts from "../locales/ja.json";

export class SyncUploadCancelledError extends Error {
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
  return Buffer.byteLength(text, "utf8");
};

export const measureSyncUploadBytes = (syncData: SyncData): number => {
  const json = JSON.stringify(syncData);
  return utf8ByteLength(json);
};

export const shouldWarnLargeSyncUpload = (byteLength: number): boolean =>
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
