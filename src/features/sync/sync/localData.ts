import {
  getLocalDataUpdatedAt,
  markLocalDataChanged,
  withSyncBatch,
} from "@/lib/storage/core";
import { migrateDateKeys } from "@/lib/dateKeyMigration";
import { collectLatestTimestamp } from "./timestamp";
import {
  collectRegisteredSyncData,
  hasRegisteredLocalSyncData,
  saveRegisteredSyncData,
} from "./featureRegistry";
import type { SyncData } from "./types";

// ログインとクラウド復元の両方が日付キー移行を実行できるよう、
// lib へ meal / weight を登録する。lib 自身は features を import しない。
import "./dateKeyMigrationRegistration";

export const collectLocalSyncData = (): Omit<
  SyncData,
  "lastModified" | "deviceId"
> => collectRegisteredSyncData();

/**
 * クラウドからのダウンロードとスナップショット復元の両方で使う。
 *
 * 渡されたデータに無いフィールドは「空」ではなく「その機能を知らない古い
 * バージョンが書いたため情報がない」とみなし、ローカルを維持する。
 * dailyProgress の null / undefined は保存しない（当日未完了であり、上書きすると
 * 他端末の完了状況が消える）。設定は上書きマージする。
 *
 * 日付キー移行は全保存のあと、このバッチの中で 1 回だけ行う。外に出すと
 * 移行の保存ごとに更新時刻が書かれ、購読側が一瞬「ローカル変更あり」と判断しうる。
 */
export const saveSyncDataToLocal = (
  data: Partial<SyncData>,
  options?: { skipTimestampUpdate?: boolean },
): void => {
  withSyncBatch(() => {
    saveRegisteredSyncData(data);
    migrateDateKeys();
  }, "restore");

  if (!options?.skipTimestampUpdate) {
    markLocalDataChanged(data.lastModified ?? Date.now());
  }
};

export const hasLocalData = (): boolean =>
  hasRegisteredLocalSyncData(collectLocalSyncData());

export const getLocalLastModified = (): number => {
  const explicitLocalLastModified = getLocalDataUpdatedAt();
  if (explicitLocalLastModified > 0) {
    return explicitLocalLastModified;
  }

  return collectLatestTimestamp(collectLocalSyncData());
};
