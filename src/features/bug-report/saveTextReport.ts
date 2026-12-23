import {
  collection,
  doc,
  getDocFromServer,
  serverTimestamp,
} from "firebase/firestore";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import { writeDirectly } from "@/lib/firestoreDirectWrite";
import { OPERATION_TIMEOUT_MS, withTimeout } from "@/lib/withTimeout";
import { BUG_REPORTS_COLLECTION } from "./constants";
import type { buildBugReportPayload } from "./helpers";
import { createReportIdForRetry } from "./reportIdForRetry";
import type { BugReportInput } from "./types";

const reportIdForRetry = createReportIdForRetry(
  () => doc(collection(getFirestoreInstance(), BUG_REPORTS_COLLECTION)).id,
);

/**
 * 画像なしの報告を保存する。応答だけが失われることがあるので、失敗したら文書があるかを確かめる。
 * 無い文書の読み取りはルールで拒否されるため、読めなければ元のエラーを投げる。
 */
export const saveTextReport = async (
  uid: string,
  input: BugReportInput,
  payload: ReturnType<typeof buildBugReportPayload>,
): Promise<string> => {
  const reportId = reportIdForRetry.get(uid, input);
  const docRef = doc(getFirestoreInstance(), BUG_REPORTS_COLLECTION, reportId);

  await withTimeout(
    async () => {
      try {
        await writeDirectly((transaction) => {
          transaction.set(docRef, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      } catch (error) {
        const saved = await getDocFromServer(docRef).catch(() => null);
        if (!saved?.exists()) throw error;
      }
    },
    OPERATION_TIMEOUT_MS,
    "bug report timed out",
  );
  reportIdForRetry.clear(reportId);
  return reportId;
};
