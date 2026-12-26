import texts from "../../locales/ja.json";
import { runStorageWrite } from "./storageWrite";

let syncBatchDepth = 0;

type RestoreWrite = {
  key: string;
  resolvedKey: string;
  before: string | null;
  after: string | null;
};

let writes: RestoreWrite[] | undefined;

/** 保存結果を返さない機能でも、復元中の失敗をバッチ全体に伝える。 */
export function runScopedWrite(key: string, write: () => void): boolean {
  const success = runStorageWrite(key, write);
  if (!success && writes) throw new Error(texts.restore.writeFailed);
  return success;
}

// 実際に書いたキーだけ控える。通常の保存や更新時刻をまとめるだけのバッチは対象外。
export function recordRestoreWrite(
  key: string,
  resolvedKey: string,
  before: string | null,
  after: string | null,
) {
  if (writes && before !== after)
    writes.push({ key, resolvedKey, before, after });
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

  const previous = writes;
  const changes =
    mode === "restore" && !previous ? ([] as RestoreWrite[]) : undefined;
  if (changes) writes = changes;
  syncBatchDepth++;
  try {
    const result = fn();
    // 通常関数がPromiseを返すケースも拒否する。
    if (result instanceof Promise) {
      throw new Error("withSyncBatch には同期関数のみ渡してください");
    }
  } catch (error) {
    writes = previous;
    if (changes) rollback(changes);
    throw error;
  } finally {
    writes = previous;
    syncBatchDepth = Math.max(0, syncBatchDepth - 1);
  }
}
