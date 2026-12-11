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
import type { SyncFeatureEntry } from "./syncFeature";
import { todoListSyncFeature } from "./todoListSyncData";
import type { SyncPayload } from "./types";
import { workoutSyncFeature } from "./workoutSyncData";

/**
 * 同期の collect / normalize / save / hasLocal が読む唯一の一覧。
 * 保存順は以前の saveSyncDataToLocal に合わせてある。
 */
export const SYNC_FEATURES: readonly SyncFeatureEntry[] = [
  routinesSyncFeature,
  dailyProgressSyncFeature,
  dailyHistorySyncFeature,
  settingsSyncFeature,
  pomodoroSyncFeature,
  workSessionSyncFeature,
  workTemplatesSyncFeature,
  weightSyncFeature,
  workoutSyncFeature,
  journalSyncFeature,
  weeklyLogSyncFeature,
  budgetSyncFeature,
  mealSyncFeature,
  presetsSyncFeature,
  todoListSyncFeature,
];

const entryByPayloadKey = new Map<keyof SyncPayload, SyncFeatureEntry>(
  SYNC_FEATURES.flatMap((entry) =>
    entry.payloadKeys.map((key) => [key, entry] as const),
  ),
);

export const registeredPayloadKeys = (): (keyof SyncPayload)[] =>
  SYNC_FEATURES.flatMap((entry) => [...entry.payloadKeys]);

export const registeredStorageKeys = (): readonly string[] =>
  SYNC_FEATURES.flatMap((entry) => [...entry.storageKeys]);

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
  for (const entry of SYNC_FEATURES) {
    entry.save(entry.normalize(partial), partial);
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
