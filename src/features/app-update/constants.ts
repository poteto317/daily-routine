/** 表示したままの画面で、新しい版を確認する間隔 (ms) */
export const VERSION_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/** 版の確認と、トップページの取り直しのそれぞれの上限 (ms) */
export const APP_UPDATE_TIMEOUT_MS = 10_000;

/** 自動で更新した版を記録する sessionStorage のキー。後ろに版を付ける */
export const AUTO_RELOADED_KEY_PREFIX = "app-update-auto-reloaded:";
