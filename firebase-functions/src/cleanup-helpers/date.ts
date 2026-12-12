/**
 * クリーンアップ対象の閾値日付を計算する
 * （1日以上前の通知履歴を削除対象とする）
 */
export const getCleanupThresholdDate = (): Date => {
  const thresholdDate = new Date();
  thresholdDate.setDate(thresholdDate.getDate() - 1);
  return thresholdDate;
};

/** 使われていない端末の登録を残す日数。FCM が未使用の Android トークンを失効させる期間に合わせる */
const SUBSCRIPTION_RETENTION_DAYS = 270;

export const getSubscriptionThresholdDate = (): Date => {
  const thresholdDate = new Date();
  thresholdDate.setDate(thresholdDate.getDate() - SUBSCRIPTION_RETENTION_DAYS);
  return thresholdDate;
};
