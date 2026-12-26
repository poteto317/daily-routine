import { FieldValue, type Firestore } from "../adminSdk";
import { BUG_REPORTS_COLLECTION } from "./constants";

/**
 * 匿名の持ち主の報告を error で終える。書いたら true を返す。
 * 他の実行が先に終端状態（issued / error）にした報告は上書きせず false を返す。
 */
export const rejectAnonymousBugReport = async (
  db: Firestore,
  reportId: string,
): Promise<boolean> => {
  const report = db.collection(BUG_REPORTS_COLLECTION).doc(reportId);

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(report);
    const status: unknown = snapshot.data()?.status;
    if (status !== "pending" && status !== "processing") return false;
    transaction.update(report, {
      status: "error",
      errorCode: "anonymous_not_allowed",
      updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  });
};
