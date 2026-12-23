import type { Firestore } from "../adminSdk";
import { API_KEY_PATTERN, hashApiKey } from "./apiKey";
import { API_KEYS_COLLECTION } from "../constants";
import { isAccountActive } from "./accountStatus";

type TimestampLike = { toMillis: () => number };

const isTimestampLike = (value: unknown): value is TimestampLike =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as TimestampLike).toMillis === "function";

export type ResolvedApiKey = {
  uid: string;
  readOnly: boolean;
  /** apiKeys のドキュメント ID。書き込み回数を数えるのに使う */
  keyHash: string;
};

export type ResolveApiKeyOptions = {
  /** 現在時刻（ms）。テスト差し替え用。省略時は Date.now() */
  nowMs?: number;
};

/**
 * API キーから uid と権限と keyHash を解決する。
 * 形式が不正なキーは Firestore を引かずに null にする。
 * 失効はドキュメント削除、または expiresAt 欠落・不正・期限切れで表す。
 * 利用時刻は更新しない（呼び出し側が、本処理と合わせて更新する）。
 */
export const resolveApiKey = async (
  db: Firestore,
  key: string,
  options: ResolveApiKeyOptions = {},
): Promise<ResolvedApiKey | null> => {
  if (!API_KEY_PATTERN.test(key)) return null;
  const keyHash = hashApiKey(key);
  const snapshot = await db.collection(API_KEYS_COLLECTION).doc(keyHash).get();
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  if (!data) return null;
  const uid = data.uid;
  if (typeof uid !== "string" || uid.length === 0) return null;

  const expiresAt = data.expiresAt;
  if (!isTimestampLike(expiresAt)) return null;
  const nowMs = options.nowMs ?? Date.now();
  if (nowMs >= expiresAt.toMillis()) return null;
  if (!(await isAccountActive(uid))) return null;

  // scope の欄があれば、値が何でも読み取り専用にする（未知の値を書き込み可にしない）
  return { uid, readOnly: data.scope !== undefined, keyHash };
};
