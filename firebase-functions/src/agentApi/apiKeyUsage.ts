import * as logger from "firebase-functions/logger";
import type { Firestore } from "../adminSdk";
import { API_KEYS_COLLECTION } from "../constants";

/**
 * キーの利用時刻だけを更新する。失敗しても API の応答は変えず、記録だけ残す。
 * 消えた文書を作り直さないように update を使う。
 */
export const recordKeyUse = async (
  db: Firestore,
  keyHash: string,
  lastUsedAt: unknown,
): Promise<void> => {
  try {
    await db
      .collection(API_KEYS_COLLECTION)
      .doc(keyHash)
      .update({ lastUsedAt });
  } catch (err) {
    logger.error("apiKeys lastUsedAt update failed", { keyHash, err });
  }
};
