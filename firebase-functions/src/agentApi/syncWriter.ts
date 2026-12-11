import type { Firestore } from "../adminSdk";
import { USERS_COLLECTION } from "../constants";
import { noSyncData, outdatedSyncData } from "./errors";
import { nextLastModified } from "./lastModified";
import { saveApiSnapshot } from "./snapshotWriter";
import { API_DEVICE_ID } from "./syncConstants";
import { findMissingFields, type SyncDocData } from "./syncDoc";

export type WriteDeps = {
  now: () => number;
  serverTimestamp: () => unknown;
};

/**
 * users/{uid} を 1 つのトランザクションで更新する。
 * 読み順はスナップショットの deviceId、payload の有無、それから users/{uid}。
 * hot（最新が API かつ payload あり）は fieldMask、それ以外は全文。
 * 変更フィールドと同期メタ情報だけを書き、変更後のスナップショットも保存する。
 */
export const applyChanges = <T extends { changes?: SyncDocData }>(
  db: Firestore,
  uid: string,
  build: (data: SyncDocData) => T,
  deps: WriteDeps,
  fields: readonly string[],
): Promise<T> =>
  db.runTransaction(async (transaction) => {
    const userRef = db.collection(USERS_COLLECTION).doc(uid);
    const snapshotsRef = userRef.collection("syncSnapshots");

    // 書き込みより先に、種別判定用の deviceId だけ読む
    const existingSnapshots = await transaction.get(
      snapshotsRef.orderBy("uploadedAt", "desc").select("deviceId"),
    );
    const latest = existingSnapshots.docs[0];
    const latestIsApi = latest?.data().deviceId === API_DEVICE_ID;

    let payloadExists = false;
    if (latest && latestIsApi) {
      const payloadSnap = await transaction.get(
        latest.ref.collection("payload").doc("main"),
      );
      payloadExists = payloadSnap.exists;
    }

    // 読取だけ fieldMask にする条件（書き込み mode の hot=latestIsApi とは別）
    const useFieldMask = latestIsApi && payloadExists;
    const userDoc = useFieldMask
      ? (await transaction.getAll(userRef, { fieldMask: [...fields] }))[0]
      : await transaction.get(userRef);
    if (!userDoc.exists) throw noSyncData();

    const current = (userDoc.data() ?? {}) as SyncDocData;
    const outcome = build(current);
    if (!outcome.changes) return outcome;
    // 書き込み対象のフィールドが無い古い形式のドキュメントには、新しく作らず中断する
    if (findMissingFields(current, Object.keys(outcome.changes)).length > 0) {
      throw outdatedSyncData();
    }

    const lastModified = nextLastModified(current.lastModified, deps.now());
    const serverTimestamp = deps.serverTimestamp();

    transaction.update(userRef, {
      ...outcome.changes,
      lastModified,
      deviceId: API_DEVICE_ID,
      updatedAt: serverTimestamp,
    });
    // payload 欠落の hot は全文 current を基点にする（partial ではない）。親の薄い data だけでは復元が欠ける。
    const payloadBase =
      latestIsApi && !payloadExists ? current : undefined;
    saveApiSnapshot({
      transaction,
      snapshotsRef,
      existing: existingSnapshots.docs,
      lastModified,
      serverTimestamp,
      changes: outcome.changes,
      mode: latestIsApi ? "hot" : "cold",
      ...(latestIsApi
        ? payloadBase !== undefined
          ? { payloadBase }
          : {}
        : { data: { ...current, ...outcome.changes } }),
    });

    return outcome;
  });
