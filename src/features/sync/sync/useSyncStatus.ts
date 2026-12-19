import { useStore } from "zustand";
import { getSyncStatusStore } from "./statusStore";
import type { SyncStatus } from "./types";

/**
 * 同期状態を購読して返す。
 * サーバー描画とハイドレーションの最初の描画ではデフォルト値を返す。
 */
export const useSyncStatus = (): SyncStatus => useStore(getSyncStatusStore());
