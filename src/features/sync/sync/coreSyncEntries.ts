import {
  getJournalHistory,
  getWeeklyLogHistory,
  saveJournalHistory,
  saveWeeklyLogHistory,
} from "@/features/journal/storage";
import { STORAGE_KEY_JOURNAL } from "@/features/journal/storageKeys";
import { STORAGE_KEY_WEEKLY_LOG } from "@/features/journal/weekly/storageKeys";
import { getMealHistory, saveMealHistory } from "@/features/meal/storage";
import { STORAGE_KEY_MEAL } from "@/features/meal/storageKeys";
import {
  getPomodoroHistory,
  savePomodoroHistory,
} from "@/features/pomodoro/storage";
import { STORAGE_KEY_POMODORO } from "@/features/pomodoro/storageKeys";
import { getPresets, savePresets } from "@/features/preset/storage";
import { STORAGE_KEY_PRESETS } from "@/features/preset/storageKeys";
import {
  getDailyProgress,
  getMonthlyHistory,
  getRoutines,
  saveDailyProgressForSync,
  saveMonthlyHistory,
  saveRoutines,
} from "@/features/routine/storage";
import {
  STORAGE_KEY_HISTORY,
  STORAGE_KEY_PROGRESS,
  STORAGE_KEY_ROUTINES,
} from "@/features/routine/storageKeys";
import { getSettings, saveSettings } from "@/features/settings/storage";
import { STORAGE_KEY_SETTINGS } from "@/features/settings/storageKeys";
import {
  getWeightHistory,
  saveWeightHistory,
} from "@/features/weight-tracker/storage";
import { STORAGE_KEY_WEIGHT } from "@/features/weight-tracker/storageKeys";
import {
  getWorkSessionHistory,
  getWorkTemplates,
  saveWorkSessionHistory,
  saveWorkTemplates,
} from "@/features/work-tracker/storage";
import {
  STORAGE_KEY_WORK_SESSIONS,
  STORAGE_KEY_WORK_TEMPLATES,
} from "@/features/work-tracker/storageKeys";
import { normalizeSettings } from "./settingsNormalize";
import type { SyncFeatureEntry } from "./syncFeature";
import { syncFieldEntry } from "./syncFieldEntry";

export const routinesSyncFeature = syncFieldEntry({
  key: "routines",
  storageKey: STORAGE_KEY_ROUTINES,
  kind: "array",
  read: getRoutines,
  write: saveRoutines,
});

/**
 * dailyProgress の null は「その日まだ何も完了していない」。
 * 欠損も null も保存しない。truthy のときだけ履歴を書かない同期用保存を使う。
 * 転送の書き出しは `progress` とし、null の日はキー自体を出さない。
 */
export const dailyProgressSyncFeature: SyncFeatureEntry = {
  payloadKeys: ["dailyProgress"],
  storageKeys: [STORAGE_KEY_PROGRESS],
  collect: () => ({ dailyProgress: getDailyProgress() }),
  normalize: (partial) => ({
    dailyProgress: partial.dailyProgress ?? getDailyProgress(),
  }),
  save: (_normalized, partial) => {
    if (partial.dailyProgress) {
      saveDailyProgressForSync(partial.dailyProgress);
    }
  },
  hasLocal: (data) => !!data.dailyProgress,
  collectForTransfer: () => {
    const progress = getDailyProgress();
    return progress === null ? {} : { progress };
  },
};

/** 転送 JSON では `history`。同期キー `dailyHistory` は書き出さない */
export const dailyHistorySyncFeature: SyncFeatureEntry = syncFieldEntry({
  key: "dailyHistory",
  storageKey: STORAGE_KEY_HISTORY,
  kind: "record",
  read: getMonthlyHistory,
  write: saveMonthlyHistory,
  collectForTransfer: () => ({ history: getMonthlyHistory() }),
});

/** 設定は常にあるため、同期対象の有無には数えない */
export const settingsSyncFeature: SyncFeatureEntry = {
  payloadKeys: ["settings"],
  storageKeys: [STORAGE_KEY_SETTINGS],
  collect: () => ({ settings: getSettings() }),
  normalize: (partial) => ({ settings: normalizeSettings(partial.settings) }),
  save: (normalized) => {
    if (!normalized.settings) return;
    saveSettings(normalized.settings);
  },
  hasLocal: () => false,
};

export const pomodoroSyncFeature = syncFieldEntry({
  key: "pomodoroHistory",
  storageKey: STORAGE_KEY_POMODORO,
  kind: "record",
  read: getPomodoroHistory,
  write: savePomodoroHistory,
});

export const workSessionSyncFeature = syncFieldEntry({
  key: "workSessionHistory",
  storageKey: STORAGE_KEY_WORK_SESSIONS,
  kind: "record",
  read: getWorkSessionHistory,
  write: saveWorkSessionHistory,
});

export const workTemplatesSyncFeature = syncFieldEntry({
  key: "workTemplates",
  storageKey: STORAGE_KEY_WORK_TEMPLATES,
  kind: "array",
  read: getWorkTemplates,
  write: saveWorkTemplates,
});

export const weightSyncFeature = syncFieldEntry({
  key: "weightHistory",
  storageKey: STORAGE_KEY_WEIGHT,
  kind: "record",
  read: getWeightHistory,
  write: saveWeightHistory,
});

export const journalSyncFeature = syncFieldEntry({
  key: "journalHistory",
  storageKey: STORAGE_KEY_JOURNAL,
  kind: "record",
  read: getJournalHistory,
  write: saveJournalHistory,
});

export const weeklyLogSyncFeature = syncFieldEntry({
  key: "weeklyLogHistory",
  storageKey: STORAGE_KEY_WEEKLY_LOG,
  kind: "record",
  read: getWeeklyLogHistory,
  write: saveWeeklyLogHistory,
});

export const mealSyncFeature = syncFieldEntry({
  key: "mealHistory",
  storageKey: STORAGE_KEY_MEAL,
  kind: "record",
  read: getMealHistory,
  write: saveMealHistory,
});

export const presetsSyncFeature = syncFieldEntry({
  key: "presets",
  storageKey: STORAGE_KEY_PRESETS,
  kind: "array",
  read: getPresets,
  write: savePresets,
});
