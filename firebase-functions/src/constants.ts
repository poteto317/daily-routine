/**
 * 祝日を表す曜日の値（daysOfWeek 配列内で使用）
 */
export const HOLIDAY_DAY_VALUE = 7;

/** 個人のクラウド同期データの保存先。 */
export const USERS_COLLECTION = "users";

/** agent API の API キーの保存先。ドキュメント ID はキーのハッシュ。 */
export const API_KEYS_COLLECTION = "apiKeys";

/** Cloud Functions が管理する端末ごとの通知設定。 */
export const NOTIFICATION_SUBSCRIPTIONS_COLLECTION =
  "notificationSubscriptions";

/** 通知の重複送信を防ぐための送信履歴コレクション名 */
export const NOTIFICATIONS_SENT_COLLECTION = "notifications_sent";
