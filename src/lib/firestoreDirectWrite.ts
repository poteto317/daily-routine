import { runTransaction, type Transaction } from "firebase/firestore";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";

/**
 * Firestore へ、端末の待ち行列に入れずに直接書く。
 *
 * setDoc や writeBatch は、つながるまで完了も失敗もせず、画面で失敗と表示した後に届くことがある。
 * トランザクションはオフラインなら失敗し、応答が無くても SDK が 1 要求 15 秒で打ち切る。
 * 再試行の間は確認の読み取りも始められないので、試行は 1 回だけにする。
 *
 * update の中で読む場合は signal を渡す。読み取りの間に時間切れになったら、書き込まずに失敗する。
 */
export const writeDirectly = (
  update: (transaction: Transaction) => void | Promise<void>,
  signal?: AbortSignal,
): Promise<void> =>
  runTransaction(
    getFirestoreInstance(),
    async (transaction) => {
      await update(transaction);
      signal?.throwIfAborted();
    },
    { maxAttempts: 1 },
  );

/** Firestore のルールで拒否された失敗か。書き込みは行われていない */
export const isPermissionDenied = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === "permission-denied";
