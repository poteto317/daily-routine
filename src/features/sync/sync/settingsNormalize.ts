import { getSettings } from "@/features/settings/storage";
import type { AppSettings } from "@/types/routine";

const mergeNestedSettingsField = <T extends object>(
  local: T | undefined,
  remote: T | undefined,
): T | undefined => {
  if (remote === undefined) {
    return local;
  }
  if (local === undefined) {
    return remote;
  }
  return { ...local, ...remote };
};

/**
 * settingsは単一オブジェクトの中に独立した設定項目が時期をずらして追加されて
 * いくため、丸ごと置き換えると古いバージョンが送ったsettingsによって新しい
 * 設定項目のユーザー値が失われる。トップレベルはローカルへ上書きマージする
 * （リモートに存在するキーはリモートの値を採用する）。
 *
 * visibleFeatures / trainDelayはさらにその内部にキーが時期をずらして追加
 * されていくネストしたオブジェクトのため、トップレベルのシャローマージだけでは
 * 「リモートが一部キーのみ持つ」場合にネスト全体が置き換わり、ローカル側の
 * 未知キーが消えてしまう。この2フィールドはキー単位でマージする。
 */
export const normalizeSettings = (
  remoteSettings: AppSettings | undefined,
): AppSettings => {
  const local = getSettings();
  if (!remoteSettings) {
    return local;
  }

  return {
    ...local,
    ...remoteSettings,
    visibleFeatures: mergeNestedSettingsField(
      local?.visibleFeatures,
      remoteSettings.visibleFeatures,
    ),
    trainDelay: mergeNestedSettingsField(
      local?.trainDelay,
      remoteSettings.trainDelay,
    ),
  };
};
