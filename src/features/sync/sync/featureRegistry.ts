import { budgetSyncFeature } from "./budgetSyncData";
import {
  dailyHistorySyncFeature,
  dailyProgressSyncFeature,
  journalSyncFeature,
  mealSyncFeature,
  pomodoroSyncFeature,
  presetsSyncFeature,
  routinesSyncFeature,
  settingsSyncFeature,
  weeklyLogSyncFeature,
  weightSyncFeature,
  workSessionSyncFeature,
  workTemplatesSyncFeature,
} from "./coreSyncEntries";
import { shoppingSyncFeature } from "./shoppingSyncData";
import type { SyncFeatureEntry } from "./syncFeature";
import { todoListSyncFeatures } from "./todoListSyncData";
import type { SyncPayload } from "./types";
import { workoutSyncFeatures } from "./workoutSyncData";

/**
 * 同期の collect / normalize / save / hasLocal が読む唯一の一覧。
 * 保存順は以前の saveSyncDataToLocal に合わせてある。
 */
const SYNC_FEATURES: readonly SyncFeatureEntry[] = [
  routinesSyncFeature,
  dailyProgressSyncFeature,
  dailyHistorySyncFeature,
  settingsSyncFeature,
  pomodoroSyncFeature,
  workSessionSyncFeature,
  workTemplatesSyncFeature,
  weightSyncFeature,
  ...workoutSyncFeatures,
  journalSyncFeature,
  weeklyLogSyncFeature,
  budgetSyncFeature,
  mealSyncFeature,
  presetsSyncFeature,
  ...todoListSyncFeatures,
  shoppingSyncFeature,
];

const entryByPayloadKey = new Map<keyof SyncPayload, SyncFeatureEntry>(
  SYNC_FEATURES.flatMap((entry) =>
    entry.payloadKeys.map((key) => [key, entry] as const),
  ),
);

export const collectRegisteredSyncData = (): SyncPayload => {
  const collected = {} as SyncPayload;
  for (const entry of SYNC_FEATURES) {
    Object.assign(collected, entry.collect());
  }
  return collected;
};

export const hasRegisteredLocalSyncData = (data: SyncPayload): boolean =>
  SYNC_FEATURES.some((entry) => entry.hasLocal(data));

/** 各エントリを正規化してから保存する。日付キー移行は呼び出し側が 1 回だけ行う */
export const saveRegisteredSyncData = (partial: Partial<SyncPayload>): void => {
  // 検証に失敗したとき、一部の機能だけが復元されるのを防ぐ。
  const prepared = SYNC_FEATURES.map((entry) => ({
    entry,
    normalized: entry.normalize(partial),
  }));
  for (const { entry, normalized } of prepared) {
    entry.save(normalized, partial);
  }
};

/**
 * 転送の書き出し。同期 collect をそのまま返さず、別名と null 進捗の省略を使う。
 * 進捗は `progress`、履歴は `history`。`dailyProgress` / `dailyHistory` は出さない。
 */
export const collectTransferPayload = (
  payloadKeys: readonly (keyof SyncPayload)[],
): Record<string, unknown> => {
  const wanted = new Set<keyof SyncPayload>(payloadKeys);
  const result: Record<string, unknown> = {};
  const seen = new Set<SyncFeatureEntry>();

  for (const key of payloadKeys) {
    const entry = entryByPayloadKey.get(key);
    if (!entry || seen.has(entry)) continue;
    seen.add(entry);

    if (entry.collectForTransfer) {
      Object.assign(result, entry.collectForTransfer());
      continue;
    }

    const collected = entry.collect();
    for (const payloadKey of entry.payloadKeys) {
      if (!wanted.has(payloadKey)) continue;
      result[payloadKey] = collected[payloadKey];
    }
  }

  return result;
};
