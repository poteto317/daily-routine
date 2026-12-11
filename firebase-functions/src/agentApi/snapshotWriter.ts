import type {
  CollectionReference,
  DocumentReference,
  QueryDocumentSnapshot,
  Transaction,
} from "../adminSdk";
import type { SyncDocData } from "./syncDoc";
import { API_DEVICE_ID, MAX_SYNC_SNAPSHOTS, META_KEYS } from "./syncConstants";

/** アプリの createSyncPayload と同じく、同期メタ情報を除いた内容にする */
export const toSnapshotPayload = (data: SyncDocData): SyncDocData =>
  Object.fromEntries(
    Object.entries(data).filter(([key]) => !META_KEYS.includes(key)),
  );

type SaveSnapshotArgs = {
  transaction: Transaction;
  snapshotsRef: CollectionReference;
  /** uploadedAt の降順で読み取り済みの既存スナップショット（deviceId のみ取得） */
  existing: QueryDocumentSnapshot[];
  /** 変更後の users/{uid} の内容 */
  data: SyncDocData;
  lastModified: number;
  serverTimestamp: unknown;
};

/** 最新のスナップショットが API 由来か（アプリ由来の復元ポイントを押し出さないための判定） */
const isLatestFromApi = (existing: QueryDocumentSnapshot[]): boolean =>
  existing[0]?.data().deviceId === API_DEVICE_ID;

/**
 * クライアントと同じ保存形。
 * 移行中は親にも data を残し、本文は payload/main にも書く（旧クライアントの昇格用）。
 * 旧クライアント退役後に親の data を外す。
 */
const writeSnapshotMetaAndPayload = (
  transaction: Transaction,
  snapshotRef: DocumentReference,
  snapshotId: string,
  args: SaveSnapshotArgs,
): void => {
  const payload = toSnapshotPayload(args.data);
  // 移行中は親にも data を残す（旧クライアントの昇格が親 data を読むため）
  transaction.set(snapshotRef, {
    id: snapshotId,
    uploadedAt: args.lastModified,
    deviceId: API_DEVICE_ID,
    data: payload,
    updatedAt: args.serverTimestamp,
  });
  transaction.set(snapshotRef.collection("payload").doc("main"), {
    data: payload,
  });
};

/** 親と、クライアントが分離した payload/main があればそれも消す */
const deleteSnapshotWithPayload = (
  transaction: Transaction,
  snapshotRef: DocumentReference,
): void => {
  transaction.delete(snapshotRef.collection("payload").doc("main"));
  transaction.delete(snapshotRef);
};

/** 最新（API 由来）のスナップショットを、同じ ID のまま上書きする */
const overwriteLatest = (args: SaveSnapshotArgs): void => {
  const latest = args.existing[0];
  writeSnapshotMetaAndPayload(args.transaction, latest.ref, latest.id, args);
};

/** 上限を超える古いスナップショットを削除し、新しいスナップショットを作成する */
const createWithRetention = (args: SaveSnapshotArgs): void => {
  const { transaction, snapshotsRef, existing } = args;
  existing
    .slice(MAX_SYNC_SNAPSHOTS - 1)
    .forEach((snapshot) =>
      deleteSnapshotWithPayload(transaction, snapshot.ref),
    );

  const snapshotRef = snapshotsRef.doc();
  writeSnapshotMetaAndPayload(transaction, snapshotRef, snapshotRef.id, args);
};

/**
 * 変更後の状態をスナップショットとして保存する。
 * 最新が API 由来なら上書きし、それ以外は保持数を守って新規作成する。
 */
export const saveApiSnapshot = (args: SaveSnapshotArgs): void => {
  if (isLatestFromApi(args.existing)) {
    overwriteLatest(args);
    return;
  }
  createWithRetention(args);
};
