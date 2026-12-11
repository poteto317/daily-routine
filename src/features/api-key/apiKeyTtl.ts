/** API キーの有効期間（90 日・ミリ秒。暦日や DST は使わない） */
export const API_KEY_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** rules の expiresAt 上限（TTL + 1 日の時計ずれ） */
export const API_KEY_EXPIRES_AT_MAX_MS = 91 * 24 * 60 * 60 * 1000;
