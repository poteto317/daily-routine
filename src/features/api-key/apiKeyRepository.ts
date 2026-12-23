import {
  Timestamp,
  collection,
  doc,
  getDocsFromServer,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import { writeDirectly } from "@/lib/firestoreDirectWrite";
import { API_KEY_TTL_MS } from "./apiKeyTtl";

const API_KEYS_COLLECTION = "apiKeys";

const apiKeyRef = (hash: string) =>
  doc(getFirestoreInstance(), API_KEYS_COLLECTION, hash);

export const listApiKeyHashes = async (uid: string): Promise<string[]> => {
  const snapshot = await getDocsFromServer(
    query(
      collection(getFirestoreInstance(), API_KEYS_COLLECTION),
      where("uid", "==", uid),
    ),
  );
  return snapshot.docs.map((keyDoc) => keyDoc.id);
};

/**
 * 新しいキーのハッシュを保存し、旧キーのハッシュをすべて削除する。
 * 1 回のトランザクションで行うため、成功すれば入れ替わり、失敗すれば何も変わらない
 * （旧キーは有効なまま、使われないキーも残らない）。
 * ルールの delete は既存ドキュメントの uid を参照するため、旧ハッシュがすでに消えていると
 * トランザクション全体が拒否される。その場合は一覧を取り直して再試行する。
 */
export const replaceApiKeyHash = async (
  uid: string,
  newHash: string,
  previousHashes: string[],
  readOnly: boolean,
): Promise<void> => {
  await writeDirectly((transaction) => {
    transaction.set(apiKeyRef(newHash), {
      uid,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + API_KEY_TTL_MS),
      // 読み書き可のキーは欄を書かない（サーバーは欄の有無で判定する）
      ...(readOnly ? { scope: "read" } : {}),
    });
    previousHashes.forEach((hash) => transaction.delete(apiKeyRef(hash)));
  });
};

/**
 * 指定したキーのハッシュを 1 回のトランザクションですべて削除する（途中まで失効した状態を作らない）。
 * ルールの delete は既存ドキュメントの uid を参照するため、すでに消えているハッシュが含まれると
 * トランザクション全体が拒否され、何も変わらない（別のタブや端末で先に失効・再発行された場合など）。
 * その場合は一覧を取り直して再試行する。
 */
export const deleteApiKeyHashes = async (hashes: string[]): Promise<void> => {
  await writeDirectly((transaction) => {
    hashes.forEach((hash) => transaction.delete(apiKeyRef(hash)));
  });
};
