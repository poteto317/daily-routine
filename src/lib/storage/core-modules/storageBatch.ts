import texts from "../../locales/ja.json";
import { getCurrentUserId } from "./userScope";
import { runStorageWrite } from "./storageWrite";

let syncBatchDepth = 0;

type RestoreWrite = {
  key: string;
  resolvedKey: string;
  before: string | null;
  after: string | null;
};

type RestoreBatch = {
  uid: string | null;
  writes: RestoreWrite[];
  failure?: Error;
};

let restore: RestoreBatch | undefined;

function abortRestore(batch: RestoreBatch, message: string): never {
  // 移行処理などが途中の例外を捕捉しても、バッチ全体は成功にしない。
  batch.failure ??= new Error(message);
  throw batch.failure;
}

function assertRestoreActive() {
  if (!restore) return;
  if (restore.failure) throw restore.failure;
  if (getCurrentUserId() !== restore.uid)
    abortRestore(restore, texts.restore.userChanged);
}

/** 保存結果を返さない機能でも、復元中の失敗をバッチ全体に伝える。 */
export function runScopedWrite(key: string, write: () => void): boolean {
  assertRestoreActive();
  const success = runStorageWrite(key, write);
  if (!success && restore) abortRestore(restore, texts.restore.writeFailed);
  return success;
}

// 実際に書いたキーだけ控える。通常の保存や更新時刻をまとめるだけのバッチは対象外。
export function recordRestoreWrite(
  key: string,
  resolvedKey: string,
  before: string | null,
  after: string | null,
) {
  if (restore && before !== after)
    restore.writes.push({ key, resolvedKey, before, after });
}

function rollback(changes: RestoreWrite[]) {
  // 元の容量に収まるよう、また同じキーへの複数の書き込みを戻せるように逆順にする。
  for (const { key, resolvedKey, before, after } of changes.reverse()) {
    runStorageWrite(key, () => {
      // 別のタブで更新済みならその内容を上書きしない。
      if (localStorage.getItem(resolvedKey) !== after) return;
      if (before === null) localStorage.removeItem(resolvedKey);
      else localStorage.setItem(resolvedKey, before);
    });
  }
}

export const isSyncBatchActive = (): boolean => syncBatchDepth > 0;

// 型レベルだけではasync関数の誤用を完全に防げないため、実行時にも検証する。
export function withSyncBatch(
  fn: () => Promise<unknown>,
  mode?: "restore",
): never;
export function withSyncBatch(fn: () => void, mode?: "restore"): void;
export function withSyncBatch(fn: () => unknown, mode?: "restore"): void {
  // async関数は最初のawaitまで同期副作用を起こすため、実行前に弾く。
  if (Object.prototype.toString.call(fn) === "[object AsyncFunction]") {
    throw new Error("withSyncBatch には同期関数のみ渡してください");
  }

  // 入れ子の処理は外側で確定した保存先と復元記録を共有する。
  const batch: RestoreBatch | undefined =
    mode === "restore" && !restore
      ? { uid: getCurrentUserId(), writes: [] }
      : undefined;
  if (batch) restore = batch;
  syncBatchDepth++;
  try {
    const result = fn();
    // 通常関数がPromiseを返すケースも拒否する。
    if (result instanceof Promise) {
      throw new Error("withSyncBatch には同期関数のみ渡してください");
    }
    // 最後の保存通知で利用者が切り替わった場合も、更新時刻を進めない。
    assertRestoreActive();
  } catch (error) {
    if (batch) {
      restore = undefined;
      rollback(batch.writes);
    }
    throw error;
  } finally {
    if (batch) restore = undefined;
    syncBatchDepth = Math.max(0, syncBatchDepth - 1);
  }
}
