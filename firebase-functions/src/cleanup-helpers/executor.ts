import type { Firestore } from "../adminSdk";
import { NOTIFICATIONS_SENT_COLLECTION } from "../constants";

/** Firestore WriteBatch の 1 回あたりの操作上限 */
const FIRESTORE_BATCH_LIMIT = 500;

/**
 * 閾値日付より古い通知履歴を Firestore から一括削除する
 */
export const deleteOldNotifications = async (
  db: Firestore,
  thresholdDate: Date,
): Promise<number> => {
  const snapshot = await db
    .collection(NOTIFICATIONS_SENT_COLLECTION)
    .where("sentAt", "<", thresholdDate)
    .get();

  const docs = snapshot.docs;
  for (let i = 0; i < docs.length; i += FIRESTORE_BATCH_LIMIT) {
    const chunk = docs.slice(i, i + FIRESTORE_BATCH_LIMIT);
    const batch = db.batch();
    for (const doc of chunk) {
      batch.delete(doc.ref);
    }
    await batch.commit();
  }

  return docs.length;
};
