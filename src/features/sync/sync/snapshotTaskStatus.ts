import { FirebaseError } from "@/lib/firebase";
import { TimeoutError, withTimeout } from "@/lib/withTimeout";
import { SYNC_TIMEOUT_MS } from "./constants";
import { getSyncErrorMessage } from "./errorMessage";
import { setSyncStatus } from "./statusStore";
import type { SyncStatus } from "./types";
import texts from "../locales/ja.json";

const TIMEOUT_CODE = "sync-timeout";

/** runSnapshotTask が投げたエラーが、時間切れによるものか */
export const isSnapshotTaskTimeout = (error: unknown): boolean =>
  error instanceof FirebaseError && error.code === TIMEOUT_CODE;

type SnapshotTaskOptions = {
  /** 失敗の内容から文言を作れないときに使う定型文 */
  fallbackMessage: string;
  /** 失敗時に投げる FirebaseError のコード（時間切れのときは TIMEOUT_CODE になる） */
  errorCode: string;
  /** 成功時に反映する同期状態。省略時は同期中を解除してエラーを消す */
  successStatus?: () => Partial<SyncStatus>;
};

const clearSyncingStatus = (): Partial<SyncStatus> => ({
  isSyncing: false,
  error: null,
});

/**
 * 同期履歴の操作を「同期中」の状態で実行する。
 *
 * - 開始時に同期中にしてエラーを消す
 * - 成功したら successStatus を反映して結果を返す
 * - 時間内に終わらなければ失敗にし、task へ渡した signal を中止する
 * - 失敗したら同期中を解除してエラー文言を状態に残し、errorCode の FirebaseError を投げる
 */
export const runSnapshotTask = async <T>(
  task: (signal: AbortSignal) => Promise<T>,
  {
    fallbackMessage,
    errorCode,
    successStatus = clearSyncingStatus,
  }: SnapshotTaskOptions,
): Promise<T> => {
  try {
    setSyncStatus({ isSyncing: true, error: null });
    const result = await withTimeout(
      task,
      SYNC_TIMEOUT_MS,
      texts.syncError.timeout,
    );
    setSyncStatus(successStatus());
    return result;
  } catch (error) {
    const errorMessage = getSyncErrorMessage(error, fallbackMessage);
    setSyncStatus({ isSyncing: false, error: errorMessage });
    throw new FirebaseError(
      errorMessage,
      error instanceof TimeoutError ? TIMEOUT_CODE : errorCode,
    );
  }
};
