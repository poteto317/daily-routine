/**
 * idle: 知らせることが無い / available: 新しい版がある
 * updating: 「更新」を押して再読み込みを待っている / failed: 更新できなかった
 */
export type AppUpdateStatus = "idle" | "available" | "updating" | "failed";

/** 通知を閉じても、設定には直近の確認結果を残す。 */
export type VersionCheckResult = "latest" | "available" | "error";
export type VersionCheckStatus = "unchecked" | "checking" | VersionCheckResult;
