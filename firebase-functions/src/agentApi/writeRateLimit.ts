import type { Firestore } from "../adminSdk";
import { rateLimited, unauthorized } from "./errors";
import { API_KEYS_COLLECTION } from "../constants";

export const WRITE_LIMIT_PER_WINDOW = 60;
export const WRITE_WINDOW_MS = 60_000;

export type WriteWindow = {
  writeWindowStart: number;
  writeWindowCount: number;
};

export type WriteDecision =
  | { allowed: true; next: WriteWindow }
  | { allowed: false; retryAfterSeconds: number };

/** 保存済みの欄と現在時刻から、この書き込みを通すかを決める */
export const decideWrite = (
  data: { writeWindowStart?: unknown; writeWindowCount?: unknown },
  nowMs: number,
): WriteDecision => {
  const { writeWindowStart: start, writeWindowCount: count } = data;
  const active =
    typeof start === "number" &&
    Number.isFinite(start) &&
    typeof count === "number" &&
    Number.isFinite(count) &&
    nowMs - start < WRITE_WINDOW_MS &&
    start - nowMs < WRITE_WINDOW_MS;
  if (!active) {
    return {
      allowed: true,
      next: { writeWindowStart: nowMs, writeWindowCount: 1 },
    };
  }
  if (count >= WRITE_LIMIT_PER_WINDOW) {
    const remainingMs = Math.min(
      start + WRITE_WINDOW_MS - nowMs,
      WRITE_WINDOW_MS,
    );
    return { allowed: false, retryAfterSeconds: Math.ceil(remainingMs / 1000) };
  }
  return {
    allowed: true,
    next: { writeWindowStart: start, writeWindowCount: count + 1 },
  };
};

/**
 * キーの書き込み回数を 1 つのトランザクションで数え、利用時刻も同じ更新で書く。
 * 上限を超えていれば 429 で、何も書かない。
 * ドキュメントが無い（認証の後に失効した）場合は 401 で、作らないように update を使う。
 */
export const consumeWriteQuota = (
  db: Firestore,
  keyHash: string,
  nowMs: number,
  lastUsedAt: unknown,
): Promise<void> =>
  db.runTransaction(async (transaction) => {
    const ref = db.collection(API_KEYS_COLLECTION).doc(keyHash);
    const data = (await transaction.get(ref)).data();
    if (!data) throw unauthorized();
    const decision = decideWrite(data, nowMs);
    if (!decision.allowed)
      throw rateLimited(decision.retryAfterSeconds, WRITE_LIMIT_PER_WINDOW);
    transaction.update(ref, { ...decision.next, lastUsedAt });
  });
