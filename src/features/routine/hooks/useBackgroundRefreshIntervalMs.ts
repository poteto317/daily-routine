import { useEffect, useState } from "react";
import { SETTINGS_NUMBER_RANGES } from "@/features/settings/state/settingsNumberRanges";
import {
  DEFAULT_SETTINGS,
  getSettings,
  SETTINGS_UPDATED_EVENT,
} from "@/features/settings/storage";

const BG_REFRESH_MIN_MS = 0;
/** 設定画面で入力できる上限と同じ値 */
const BG_REFRESH_MAX_MS =
  SETTINGS_NUMBER_RANGES.backgroundRefreshIntervalMinutes.max * 60 * 1000;
const BG_REFRESH_DEFAULT_MS =
  (DEFAULT_SETTINGS.backgroundRefreshIntervalMinutes ?? 30) * 60 * 1000;

/**
 * localStorage から読んだ値は型崩れ（string/null/NaN）している可能性があるため
 * null/undefined・非有限数・負値を明示的にデフォルトへフォールバックし、
 * 上限をクランプして安全な ms 値に変換する。
 */
const resolveBackgroundRefreshIntervalMs = (raw: unknown): number => {
  if (raw == null) return BG_REFRESH_DEFAULT_MS;
  const minutes = Number(raw);
  if (!Number.isFinite(minutes) || minutes < 0) {
    return BG_REFRESH_DEFAULT_MS;
  }
  const ms = minutes * 60 * 1000;
  return Math.min(Math.max(ms, BG_REFRESH_MIN_MS), BG_REFRESH_MAX_MS);
};

const readBackgroundRefreshIntervalMs = (): number =>
  resolveBackgroundRefreshIntervalMs(
    getSettings().backgroundRefreshIntervalMinutes,
  );

/**
 * 設定の「自動更新間隔」をミリ秒で返す。0 は自動更新なし。
 * 読むのは、最初の描画と SETTINGS_UPDATED_EVENT を受け取ったときだけ。
 */
export const useBackgroundRefreshIntervalMs = (): number => {
  const [intervalMs, setIntervalMs] = useState(readBackgroundRefreshIntervalMs);

  // SETTINGS_UPDATED_EVENT は saveSettings が呼ばれたときのみ発火する。
  // ルーティン保存など高頻度な操作では発火されないため、不要な getSettings() 呼び出しを防ぐ。
  useEffect(() => {
    const handleSettingsChange = () => {
      setIntervalMs(readBackgroundRefreshIntervalMs());
    };
    window.addEventListener(SETTINGS_UPDATED_EVENT, handleSettingsChange);
    return () => {
      window.removeEventListener(SETTINGS_UPDATED_EVENT, handleSettingsChange);
    };
  }, []);

  return intervalMs;
};
