/**
 * 前回この端末でログインしていたユーザーの記録。
 *
 * 認証の照会が終わる前に、どのユーザーのデータを表示するかを決めるために使う。
 * 同期の対象ではないので、変更の世代や更新時刻を進める storageItems は使わない。
 */
const LAST_SIGNED_IN_UID_KEY = "last-signed-in-uid";

/** 記録が無い、または読めないときは null を返す */
export const getLastSignedInUid = (): string | null => {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(LAST_SIGNED_IN_UID_KEY) || null;
  } catch {
    return null;
  }
};

export const clearLastSignedInUid = (): void => {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(LAST_SIGNED_IN_UID_KEY);
  } catch {
    // 触れない環境では読み取りも null になるため、記録は使われない
  }
};

export const saveLastSignedInUid = (uid: string): void => {
  if (typeof window === "undefined" || getLastSignedInUid() === uid) return;
  // 保存に失敗したとき、前のユーザーの記録を残さない
  clearLastSignedInUid();
  try {
    localStorage.setItem(LAST_SIGNED_IN_UID_KEY, uid);
  } catch {
    // 次の起動で照会を待つだけなので、利用者には知らせない
  }
};
