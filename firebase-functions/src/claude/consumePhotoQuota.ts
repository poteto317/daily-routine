import { createHash } from "node:crypto";
import { HttpsError } from "firebase-functions/v2/https";
import type { Firestore } from "../adminSdk";
import { toJstDateKey } from "../agentApi/operations/jstTime";

export const PHOTO_DAILY_LIMIT = 20;
type PhotoUsage = "workoutPhotoUsage" | "budgetReceiptUsage";

/**
 * 利用者の当日（JST）の判定回数を 1 つ消費する。上限に達していれば何も書かずに
 * resource-exhausted にする。日付が違う・値が不正な記録は 1 から数え直す。
 */
export const consumePhotoQuota = async (
  db: Firestore,
  collection: PhotoUsage,
  uid: string,
  nowMs: number,
): Promise<void> => {
  const ref = db
    .collection(collection)
    .doc(createHash("sha256").update(uid).digest("hex"));
  const date = toJstDateKey(new Date(nowMs));

  await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    const count: unknown = data?.date === date ? data?.count : 0;
    const used =
      typeof count === "number" && Number.isSafeInteger(count) && count >= 0
        ? count
        : 0;
    if (used >= PHOTO_DAILY_LIMIT) {
      throw new HttpsError("resource-exhausted", "Daily limit reached");
    }
    tx.set(ref, { date, count: used + 1 });
  });
};
