import {
  runTransaction,
  type DocumentReference,
  type DocumentSnapshot,
  type Transaction,
} from "firebase/firestore";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";

/**
 * Firestore へ、端末の待ち行列に入れずに直接書く。
 *
 * setDoc や writeBatch は、つながるまで完了も失敗もせず、画面で失敗と表示した後に届くことがある。
 * トランザクションはオフラインなら失敗し、応答が無くても SDK が 1 要求 15 秒で打ち切る。
 * 再試行の間は確認の読み取りも始められないので、試行は 1 回だけにする。
 *
 * signal を渡すと、update が終わった時点で時間切れなら、確定を要求せずに失敗する。
 * update の中で読む場合や、時間切れの後に書き始めたくない場合に渡す。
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

/**
 * 購読やキャッシュを通さずに、サーバーの今の内容を 1 件読む。
 * getDocFromServer は、購読中の文書では購読が最後に受け取った内容を返す。
 * 読むだけなので、試行回数は SDK の既定のままにする。
 */
export const readDirectly = (
  ref: DocumentReference,
): Promise<DocumentSnapshot> =>
  runTransaction(getFirestoreInstance(), (transaction) => transaction.get(ref));

/** Firestore のルールで拒否された失敗か。書き込みは行われていない */
export const isPermissionDenied = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === "permission-denied";
