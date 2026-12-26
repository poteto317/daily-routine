import { createStore, type StoreApi } from "zustand/vanilla";
import { DEFAULT_SYNC_STATUS, SYNC_STATUS_KEY } from "./constants";
import type { SyncStatus } from "./types";

/**
 * localStorage に保存された同期状態を読む。
 * 保存値が無い・壊れている・読めないときはデフォルト値を返す。
 */
export const getSyncStatus = (): SyncStatus => {
  if (typeof window === "undefined") return DEFAULT_SYNC_STATUS;

  try {
    const stored = localStorage.getItem(SYNC_STATUS_KEY);
    if (!stored) return DEFAULT_SYNC_STATUS;
    return {
      ...DEFAULT_SYNC_STATUS,
      ...(JSON.parse(stored) as Partial<SyncStatus>),
    };
  } catch {
    return DEFAULT_SYNC_STATUS;
  }
};

/**
 * 画面が読む同期状態のストア（zustand）。
 *
 * 保存先は従来どおり localStorage で、このストアは画面向けの写し。
 * ヘッダーと設定画面が同じ値を購読できるよう、アプリ全体で 1 つだけ持つ。
 * 以前は window の sync-status-changed イベントで配っていたが、
 * 購読する側がそれぞれ「初期値の読み込み」と「イベントの購読」を書く必要があった。
 *
 * 初期状態はデフォルト値にし、作成直後に保存値を入れる。
 * zustand の useStore はサーバー描画とハイドレーションで getInitialState() を使うため、
 * 初期状態をデフォルト値にしておくとサーバーの描画と食い違わない。
 *
 * モジュールの読み込み時ではなく最初に使われたときに作る。
 * 読み込み時に作ると、それより後に書かれた localStorage を拾えないため。
 */
let syncStatusStore: StoreApi<SyncStatus> | undefined;

export const getSyncStatusStore = (): StoreApi<SyncStatus> => {
  if (!syncStatusStore) {
    syncStatusStore = createStore<SyncStatus>()(() => DEFAULT_SYNC_STATUS);
    if (typeof window !== "undefined") {
      syncStatusStore.setState(getSyncStatus(), true);
    }
  }
  return syncStatusStore;
};

/** 画面向けの同期状態。同じ状態なら同じ参照を返す（useSyncExternalStore の snapshot に使える） */
export const getSyncStatusSnapshot = (): SyncStatus =>
  getSyncStatusStore().getState();

/** 同期状態の変化を購読し、解除関数を返す */
export const subscribeSyncStatus = (listener: () => void): (() => void) =>
  getSyncStatusStore().subscribe(() => listener());

/** 直近の保存に失敗したか。失敗している間は、保存値よりストアの方が新しい */
let isStorageOutdated = false;

/**
 * localStorage にのみ保存する（ストアは更新しない）。
 * SSR 環境では localStorage へのアクセスを行わず、計算後の値を返す。
 */
const setSyncStatusToStorage = (status: Partial<SyncStatus>): SyncStatus => {
  const current = getSyncStatus();
  const updated = { ...current, ...status };
  if (typeof window === "undefined") return updated;
  try {
    localStorage.setItem(SYNC_STATUS_KEY, JSON.stringify(updated));
    isStorageOutdated = false;
  } catch {
    isStorageOutdated = true;
    // SecurityError 等（プライベートブラウジング等）は無視
  }
  return updated;
};

const SYNC_STATUS_COMPARE_KEYS = {
  isSyncing: true,
  lastSyncTime: true,
  localLastModified: true,
  remoteLastModified: true,
  hasRemoteChanges: true,
  hasLocalChanges: true,
  error: true,
} as const satisfies Record<keyof SyncStatus, true>;

const isSameSyncStatus = (a: SyncStatus, b: SyncStatus): boolean =>
  (Object.keys(SYNC_STATUS_COMPARE_KEYS) as (keyof SyncStatus)[]).every(
    (key) => a[key] === b[key],
  );

/**
 * ストアを保存後の状態に合わせる。
 * 中身が同じなら更新しない（購読側の再描画を起こさない）。
 */
const publishSyncStatus = (status: SyncStatus): void => {
  const store = getSyncStatusStore();
  if (isSameSyncStatus(store.getState(), status)) return;
  store.setState(status, true);
};

export const setSyncStatus = (status: Partial<SyncStatus>): void => {
  const current = getSyncStatus();
  const updated = { ...current, ...status };
  if (!isSameSyncStatus(current, updated)) {
    setSyncStatusToStorage(status);
  }
  if (typeof window === "undefined") return;
  publishSyncStatus(updated);
};

/**
 * ページロード時に localStorage へ残留した isSyncing: true をリセットし、
 * ストアを保存値に合わせる（別タブなどで保存値が変わっていた場合も拾う）。
 */
export const resetStaleSyncingState = (): void => {
  if (typeof window === "undefined") return;
  const current = getSyncStatus();
  const updated = current.isSyncing
    ? setSyncStatusToStorage({ isSyncing: false })
    : current;
  publishSyncStatus(updated);
};

/**
 * ストアを localStorage の保存値に合わせる（保存値は変えない）。
 * 画面を開いたときに呼び、別タブなどで保存値が変わっていた場合も拾う。
 *
 * isSyncing はこのタブの値を保つ。別タブの同期中の値を入れると、その同期が終わっても
 * このタブには伝わらず、ヘッダーの同期ボタンが無効のまま残るため。
 * 保存に失敗しているときは、古い保存値で上書きしないよう何もしない。
 */
export const refreshSyncStatusFromStorage = (): void => {
  if (typeof window === "undefined" || isStorageOutdated) return;
  const { isSyncing } = getSyncStatusSnapshot();
  publishSyncStatus({ ...getSyncStatus(), isSyncing });
};
