import { createHash } from "node:crypto";
import { HttpsError } from "firebase-functions/v2/https";
import type { Firestore } from "../adminSdk";
import { toJstDateKey } from "../date-utils/jstTime";

export const PHOTO_DAILY_LIMIT = 20;
/** 全利用者の合計の上限（機能ごと）。アカウントを大量に作られても料金が膨らまないようにする */
export const PHOTO_TOTAL_DAILY_LIMIT = 200;
type PhotoUsage = "workoutPhotoUsage" | "budgetReceiptUsage";

/**
 * 利用者の当日（JST）の判定回数を 1 つ消費する。利用者ごとか全利用者の合計が
 * 上限に達していれば何も書かずに resource-exhausted にする。
 * 日付が違う・値が不正な記録は 1 から数え直す。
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
  // 利用者の文書 ID は 16 進数だけなので、この名前とは重ならない
  const totalRef = db.collection(collection).doc("_total");
  const date = toJstDateKey(new Date(nowMs));

  await db.runTransaction(async (tx) => {
    const used = usedOn((await tx.get(ref)).data(), date);
    const total = usedOn((await tx.get(totalRef)).data(), date);
    if (used >= PHOTO_DAILY_LIMIT || total >= PHOTO_TOTAL_DAILY_LIMIT) {
      throw new HttpsError("resource-exhausted", "Daily limit reached");
    }
    tx.set(ref, { date, count: used + 1 });
    tx.set(totalRef, { date, count: total + 1 });
  });
};

const usedOn = (
  data: Record<string, unknown> | undefined,
  date: string,
): number => {
  const count: unknown = data?.date === date ? data?.count : 0;
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0
    ? count
    : 0;
};
