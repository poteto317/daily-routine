import {
  getDocFromServer,
  type DocumentReference,
  type DocumentSnapshot,
} from "firebase/firestore";
import { FirebaseError } from "@/lib/firebase";
import { readDirectly } from "@/lib/firestoreDirectWrite";
import { getCurrentUserId } from "@/lib/storage/core";
import { isUploadEchoMissing } from "./pendingUploadEcho";
import { extractTimestamp } from "./timestamp";
import texts from "../locales/ja.json";

/**
 * 最新の同期データを読む。
 * この端末のアップロードが購読に届いていなければ、古い内容が返るので、購読を通さずに読み直す。
 */
export const readLatestSyncDoc = async (
  docRef: DocumentReference,
  userId: string,
  signal: AbortSignal,
): Promise<DocumentSnapshot> => {
  const docSnap = await getDocFromServer(docRef);
  // 時間切れの後に届いたデータで、端末のデータを変えない
  signal.throwIfAborted();
  const lastModified = docSnap.exists()
    ? extractTimestamp(docSnap.data().lastModified)
    : 0;
  if (!isUploadEchoMissing(userId, lastModified)) return docSnap;

  const latest = await readDirectly(docRef).catch(() => null);
  signal.throwIfAborted();
  if (!latest || getCurrentUserId() !== userId) {
    throw new FirebaseError(
      texts.syncError.downloadFailed,
      "upload-not-visible",
    );
  }
  return latest;
};
