import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
  type Transaction,
  type WriteBatch,
} from "firebase/firestore";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import { writeDirectly } from "@/lib/firestoreDirectWrite";
import { resolveSnapshotPayload } from "./resolveSnapshotPayload";
import { createSyncPayload } from "./syncPayload";
import { extractTimestamp } from "./timestamp";
import type {
  SyncData,
  SyncPayload,
  SyncSnapshot,
  SyncSnapshotMeta,
} from "./types";

/*
 * 同期スナップショットの Firestore 読み書き。
 *
 * - 履歴メタ: users/{uid}/syncSnapshots/{snapshotId}
 * - 履歴本文: users/{uid}/syncSnapshots/{snapshotId}/payload/main
 * - 最新の同期データ: users/{uid}
 *
 * アプリの一覧 API はメタのみ返す。移行中は旧クライアント昇格のため親にも data を書く
 * （Firestore 一覧転送の削減は、親 data を外したあとに完了する）。
 * 保存形は agentApi/snapshotWriter と同じ契約。
 */

type SnapshotMetaFields = {
  uploadedAt: number;
  deviceId: string;
};

type SnapshotPayloadFields = {
  data: SyncPayload;
};

const getSyncSnapshotsCollectionRef = (userId: string) => {
  return collection(getFirestoreInstance(), "users", userId, "syncSnapshots");
};

const getSnapshotRef = (userId: string, snapshotId: string) =>
  doc(getSyncSnapshotsCollectionRef(userId), snapshotId);

const getSnapshotPayloadRef = (userId: string, snapshotId: string) =>
  doc(getSnapshotRef(userId, snapshotId), "payload", "main");

const getLatestSyncDataRef = (userId: string) => {
  return doc(getFirestoreInstance(), "users", userId);
};

/** 最新の同期データ（users/{uid}）の保存形 */
const toLatestSyncDoc = (
  data: SyncPayload,
  uploadedAt: number,
  deviceId: string,
) => ({
  ...data,
  lastModified: uploadedAt,
  deviceId,
  updatedAt: serverTimestamp(),
});

/**
 * 履歴を新しい順（uploadedAt の降順）でメタのみ取得する。
 * サーバーから読み、まだ届いていない（送信待ちの）履歴は除く（今は待ち行列に入る追加は無く、足したときの備え）。
 * maxCount を渡すと、新しい方からその件数までにする（親文書の data も受信するため）
 */
export const listSnapshotsNewestFirst = async (
  userId: string,
  maxCount?: number,
): Promise<SyncSnapshotMeta[]> => {
  const snapshotDocs = await getDocsFromServer(
    query(
      getSyncSnapshotsCollectionRef(userId),
      orderBy("uploadedAt", "desc"),
      ...(maxCount === undefined ? [] : [limit(maxCount)]),
    ),
  );
  return snapshotDocs.docs
    .filter((snapshotDoc) => !snapshotDoc.metadata.hasPendingWrites)
    .map((snapshotDoc) => {
      const fields = snapshotDoc.data() as SnapshotMetaFields;
      return {
        id: snapshotDoc.id,
        uploadedAt: fields.uploadedAt,
        deviceId: fields.deviceId,
      };
    });
};

/** 履歴を 1 件取得する（本文必須）。無ければ null */
export const readSnapshot = async (
  userId: string,
  snapshotId: string,
): Promise<SyncSnapshot | null> => {
  const snapshotDoc = await getDocFromServer(
    getSnapshotRef(userId, snapshotId),
  );
  if (!snapshotDoc.exists()) return null;

  const meta = snapshotDoc.data() as SnapshotMetaFields & {
    data?: SyncPayload;
  };

  const payloadDoc = await getDocFromServer(
    getSnapshotPayloadRef(userId, snapshotId),
  );
  const payloadFields = payloadDoc.exists()
    ? (payloadDoc.data() as SnapshotPayloadFields)
    : undefined;
  const payloadData = resolveSnapshotPayload(meta.data, {
    exists: payloadDoc.exists(),
    data: payloadFields?.data,
  });

  if (!payloadData) return null;

  return {
    id: snapshotDoc.id,
    uploadedAt: meta.uploadedAt,
    deviceId: meta.deviceId,
    data: payloadData,
  };
};

/**
 * アップロードするデータを、最新の同期データと新しい履歴（メタと本文）として
 * 1 回の要求でまとめて書く。作った履歴の ID を返す。
 * writeBatch は JSON を URL エンコードして送り、日本語のデータでは送信量が 2 倍以上になるので使わない。
 */
export const saveUploadWithSnapshot = async (
  userId: string,
  syncData: SyncData,
  signal: AbortSignal,
): Promise<string> => {
  const snapshotRef = doc(getSyncSnapshotsCollectionRef(userId));
  const { lastModified, deviceId } = syncData;
  const payload = createSyncPayload(syncData);
  await writeDirectly((transaction) => {
    transaction.set(
      getLatestSyncDataRef(userId),
      toLatestSyncDoc(payload, lastModified, deviceId),
    );
    // 移行中は親にも data を残す（旧クライアントが nextLatest.data で昇格するため）
    transaction.set(snapshotRef, {
      id: snapshotRef.id,
      uploadedAt: lastModified,
      deviceId,
      data: payload,
      updatedAt: serverTimestamp(),
    });
    transaction.set(getSnapshotPayloadRef(userId, snapshotRef.id), {
      data: payload,
    });
  }, signal);
  return snapshotRef.id;
};

/** 裏で行う整理で、履歴を 1 件削除する（本文と親を同一バッチ） */
export const deleteSnapshot = async (
  userId: string,
  snapshotId: string,
): Promise<void> => {
  // delete は文書が無くても成功する。旧形式の payload 欠落はそのまま通る。
  const batch = writeBatch(getFirestoreInstance());
  deleteSnapshotIn(batch, userId, snapshotId);
  await batch.commit();
};

const deleteSnapshotIn = (
  writer: Transaction | WriteBatch,
  userId: string,
  snapshotId: string,
): void => {
  writer.delete(getSnapshotPayloadRef(userId, snapshotId));
  writer.delete(getSnapshotRef(userId, snapshotId));
};

/** 利用者の操作で履歴を 1 件削除する。オフラインなら失敗し、後から反映されない */
export const deleteSnapshotDirectly = (
  userId: string,
  snapshotId: string,
): Promise<void> =>
  writeDirectly((transaction) =>
    deleteSnapshotIn(transaction, userId, snapshotId),
  );

/**
 * 最新の履歴（target）の削除と、最新の同期データ（users/{uid}）の差し替えを、まとめて行う。
 * next があればその内容にし、無ければ最新の同期データも消す。
 * 日時が target と違うときは、別の端末や API が新しい内容を書いた後なので、同期データに触らない。
 */
export const deleteSnapshotAndPromoteNext = (
  userId: string,
  target: SyncSnapshotMeta,
  next: SyncSnapshot | null,
  signal: AbortSignal,
): Promise<void> =>
  writeDirectly(async (transaction) => {
    const latestRef = getLatestSyncDataRef(userId);
    const latest = await transaction.get(latestRef);
    if (
      latest.exists() &&
      extractTimestamp(latest.data().lastModified) === target.uploadedAt
    ) {
      if (next) {
        transaction.set(
          latestRef,
          toLatestSyncDoc(next.data, next.uploadedAt, next.deviceId),
        );
      } else {
        transaction.delete(latestRef);
      }
    }
    deleteSnapshotIn(transaction, userId, target.id);
  }, signal);
