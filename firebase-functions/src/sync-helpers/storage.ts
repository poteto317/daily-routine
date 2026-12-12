import { createHash } from "node:crypto";
import { FieldValue, type Firestore } from "../adminSdk";
import { NOTIFICATION_SUBSCRIPTIONS_COLLECTION } from "../constants";
import { buildNotificationSlots } from "../notification-helpers/notification-slots";
import type { Routine } from "../types";
import {
  MAX_EVICTIONS_PER_REQUEST,
  MAX_SUBSCRIPTIONS_PER_OWNER,
  selectSubscriptionsToEvict,
} from "./eviction";

/** 端末の登録と所有者の確認を同じトランザクションで行う。 */
export const saveNotificationSubscription = async (
  db: Firestore,
  ownerUid: string,
  fcmToken: string,
  routines: Routine[],
): Promise<boolean> => {
  const key = createHash("sha256").update(fcmToken).digest("hex");
  const collection = db.collection(NOTIFICATION_SUBSCRIPTIONS_COLLECTION);
  const ref = collection.doc(key);
  const notificationSlots = buildNotificationSlots(routines);
  return db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists && existing.data()?.ownerUid !== ownerUid) return false;

    // 件数が増えるのは新規作成のときだけ。読み取りは書き込みより先に済ませる
    if (!existing.exists) {
      const owned = await tx.get(
        collection
          .where("ownerUid", "==", ownerUid)
          .select("updatedAt")
          .limit(MAX_SUBSCRIPTIONS_PER_OWNER - 1 + MAX_EVICTIONS_PER_REQUEST),
      );
      selectSubscriptionsToEvict(
        owned.docs.map((doc) => ({
          ref: doc.ref,
          updatedAt: doc.data().updatedAt,
        })),
      ).forEach((oldRef) => tx.delete(oldRef));
    }

    tx.set(ref, {
      ownerUid,
      fcmToken,
      routines,
      notificationSlots,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  });
};
