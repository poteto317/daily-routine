/**
 * TrainDelayNotification コンポーネント用のヘルパー関数
 */

import texts from "./locales/ja.json";

const severity = {
  minor: {
    icon: "ℹ️",
    colorClass:
      "bg-yellow-100 dark:bg-yellow-200 border-yellow-400 dark:border-yellow-500",
  },
  moderate: {
    icon: "⚠️",
    colorClass:
      "bg-orange-100 dark:bg-orange-200 border-orange-400 dark:border-orange-500",
  },
  major: {
    icon: "🚨",
    colorClass: "bg-red-100 dark:bg-red-200 border-red-400 dark:border-red-500",
  },
} as const;

export const getDelaySeverity = (delayMinutes: number) => {
  if (delayMinutes >= 30) return severity.major;
  if (delayMinutes >= 15) return severity.moderate;
  return severity.minor;
};

export const getDelaySeverityColorClass = (delayMinutes: number): string =>
  getDelaySeverity(delayMinutes).colorClass;
export const getDelaySeverityIcon = (delayMinutes: number): string =>
  getDelaySeverity(delayMinutes).icon;

/**
 * 遅延表示用の最終更新時刻を整形
 */
export const formatDelayLastUpdatedTime = (isoString: string): string => {
  const date = new Date(isoString);

  return date.toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

/**
 * 遅延分数テキストを取得
 */
export const getDelayMinutesText = (delayMinutes: number): string => {
  return texts.trainDelay.delayMinutesTemplate.replace(
    "{minutes}",
    String(delayMinutes),
  );
};

/**
 * 遅延理由テキストを取得
 */
export const getDelayReasonText = (reason: string): string => {
  return texts.trainDelay.delayReasonTemplate.replace("{reason}", () => reason);
};
