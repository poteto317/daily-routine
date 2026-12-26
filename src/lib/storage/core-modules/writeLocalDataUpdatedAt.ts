export const LOCAL_DATA_UPDATED_AT_KEY = "local-data-updated-at";
export const LOCAL_DATA_UPDATED_AT_EVENT = "local-data-updated-at-changed";

/**
 * 更新時刻を書き、変更イベントを送る。
 * 失敗したときの扱いは呼び出し側で違うため、例外はそのまま投げる
 */
export const writeLocalDataUpdatedAt = (
  scopedKey: string,
  timestamp: number,
): void => {
  localStorage.setItem(scopedKey, String(timestamp));
  window.dispatchEvent(
    new CustomEvent(LOCAL_DATA_UPDATED_AT_EVENT, {
      detail: { timestamp },
    }),
  );
};
