import type { Firestore } from "../adminSdk";
import { NOTIFICATION_SUBSCRIPTIONS_COLLECTION } from "../constants";

const BATCH_SIZE = 500;
/** 1 回の実行の上限（10,000 件）。残りは翌日に削除する */
const MAX_BATCHES_PER_RUN = 20;

/** 閾値より更新が古い端末の登録を削除する */
export const deleteStaleSubscriptions = async (
  db: Firestore,
  thresholdDate: Date,
): Promise<number> => {
  const query = db
    .collection(NOTIFICATION_SUBSCRIPTIONS_COLLECTION)
    .where("updatedAt", "<", thresholdDate)
    .select()
    .limit(BATCH_SIZE);
  let deleted = 0;
  for (let i = 0; i < MAX_BATCHES_PER_RUN; i += 1) {
    const { docs } = await query.get();
    if (docs.length === 0) break;
    const batch = db.batch();
    for (const doc of docs) {
      // 取得した後に更新された登録は消さない。失敗したら翌日の実行でやり直す
      batch.delete(doc.ref, { lastUpdateTime: doc.updateTime });
    }
    await batch.commit();
    deleted += docs.length;
    if (docs.length < BATCH_SIZE) break;
  }
  return deleted;
};
