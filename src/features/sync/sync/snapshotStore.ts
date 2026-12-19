import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import { resolveSnapshotPayload } from "./resolveSnapshotPayload";
import type { SyncPayload, SyncSnapshot, SyncSnapshotMeta } from "./types";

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

/** 履歴を新しい順（uploadedAt の降順）でメタのみ取得する */
export const listSnapshotsNewestFirst = async (
  userId: string,
): Promise<SyncSnapshotMeta[]> => {
  const snapshotDocs = await getDocs(
    query(getSyncSnapshotsCollectionRef(userId), orderBy("uploadedAt", "desc")),
  );
  return snapshotDocs.docs.map((snapshotDoc) => {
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
  const snapshotDoc = await getDoc(getSnapshotRef(userId, snapshotId));
  if (!snapshotDoc.exists()) return null;

  const meta = snapshotDoc.data() as SnapshotMetaFields & {
    data?: SyncPayload;
  };

  const payloadDoc = await getDoc(getSnapshotPayloadRef(userId, snapshotId));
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

/** 履歴を新しい ID で 1 件追加する（メタと本文を分離・同一バッチ） */
export const createSnapshot = async (
  userId: string,
  snapshot: Omit<SyncSnapshot, "id">,
): Promise<void> => {
  const firestore = getFirestoreInstance();
  const snapshotRef = doc(getSyncSnapshotsCollectionRef(userId));
  const batch = writeBatch(firestore);
  // 移行中は親にも data を残す（旧クライアントが nextLatest.data で昇格するため）
  batch.set(snapshotRef, {
    id: snapshotRef.id,
    uploadedAt: snapshot.uploadedAt,
    deviceId: snapshot.deviceId,
    data: snapshot.data,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(snapshotRef, "payload", "main"), {
    data: snapshot.data,
  });
  await batch.commit();
};

/** 履歴を 1 件削除する（本文と親を同一バッチ） */
export const deleteSnapshot = async (
  userId: string,
  snapshotId: string,
): Promise<void> => {
  // delete は文書が無くても成功する。旧形式の payload 欠落はそのまま通る。
  const batch = writeBatch(getFirestoreInstance());
  batch.delete(getSnapshotPayloadRef(userId, snapshotId));
  batch.delete(getSnapshotRef(userId, snapshotId));
  await batch.commit();
};

/** 最新の同期データ（users/{uid}）を指定した内容で上書きする */
export const saveLatestSyncData = async (
  userId: string,
  data: SyncPayload,
  uploadedAt: number,
  deviceId: string,
): Promise<void> => {
  await setDoc(getLatestSyncDataRef(userId), {
    ...data,
    lastModified: uploadedAt,
    deviceId,
    updatedAt: serverTimestamp(),
  });
};

/** 最新の同期データ（users/{uid}）を削除する */
export const deleteLatestSyncData = async (userId: string): Promise<void> => {
  await deleteDoc(getLatestSyncDataRef(userId));
};
