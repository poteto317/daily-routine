import {
  FieldPath,
  type CollectionReference,
  type DocumentReference,
  type QueryDocumentSnapshot,
  type Transaction,
} from "../adminSdk";
import type { SyncDocData } from "./syncDoc";
import { API_DEVICE_ID, MAX_SYNC_SNAPSHOTS, META_KEYS } from "./syncConstants";

/** アプリの createSyncPayload と同じく、同期メタ情報を除いた内容にする */
export const toSnapshotPayload = (data: SyncDocData): SyncDocData =>
  Object.fromEntries(
    Object.entries(data).filter(([key]) => !META_KEYS.includes(key)),
  );

/** スナップショットの本文（payload/main）の参照 */
export const snapshotPayloadRef = (
  snapshotRef: DocumentReference,
): DocumentReference => snapshotRef.collection("payload").doc("main");

type SaveSnapshotArgs = {
  transaction: Transaction;
  snapshotsRef: CollectionReference;
  /** uploadedAt の降順で読み取り済みの既存スナップショット（deviceId のみ取得） */
  existing: QueryDocumentSnapshot[];
  /** 変更後の users/{uid} の内容。cold の新規スナップショットに使う（hot では不要） */
  data?: SyncDocData;
  lastModified: number;
  serverTimestamp: unknown;
  /** hot で data.<k> を更新する変更 */
  changes?: SyncDocData;
  /** hot: 最新 API を上書き。cold: 新規作成 */
  mode: "hot" | "cold";
  /**
   * hot で payload/main が無いときの二重 set の基点。
   * 呼び出し側は users/{uid} の全文 current を渡す（partial は不可）。
   * 未指定なら payload ありとみなして差分更新する。
   */
  payloadBase?: SyncDocData;
};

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
  const payload = toSnapshotPayload(args.data ?? {});
  // 移行中は親にも data を残す（旧クライアントの昇格が親 data を読むため）
  transaction.set(snapshotRef, {
    id: snapshotId,
    uploadedAt: args.lastModified,
    deviceId: API_DEVICE_ID,
    data: payload,
    updatedAt: args.serverTimestamp,
  });
  transaction.set(snapshotPayloadRef(snapshotRef), {
    data: payload,
  });
};

/** 親と、クライアントが分離した payload/main があればそれも消す */
const deleteSnapshotWithPayload = (
  transaction: Transaction,
  snapshotRef: DocumentReference,
): void => {
  transaction.delete(snapshotPayloadRef(snapshotRef));
  transaction.delete(snapshotRef);
};

const dataFieldEntries = (changes: SyncDocData): Array<[FieldPath, unknown]> =>
  Object.entries(toSnapshotPayload(changes)).map(([key, value]) => [
    new FieldPath("data", key),
    value,
  ]);

const updateFields = (
  transaction: Transaction,
  ref: DocumentReference,
  entries: ReadonlyArray<readonly [string | FieldPath, unknown]>,
): void => {
  const [first, ...rest] = entries;
  if (!first) return;
  transaction.update(
    ref,
    first[0],
    first[1],
    ...rest.flatMap(([field, value]) => [field, value]),
  );
};

/** hot: 親 data.<k> と payload/main の data.<k> を両方 FieldPath 更新する */
const overwriteHotFields = (args: SaveSnapshotArgs): void => {
  const latest = args.existing[0];
  const dataEntries = dataFieldEntries(args.changes ?? {});
  updateFields(args.transaction, latest.ref, [
    ["uploadedAt", args.lastModified],
    ["deviceId", API_DEVICE_ID],
    ["updatedAt", args.serverTimestamp],
    ...dataEntries,
  ]);
  updateFields(args.transaction, snapshotPayloadRef(latest.ref), dataEntries);
};

/** payload 欠落時は渡し済みの全文基点（users の current）で二重 set へ戻す */
const overwriteFromPayloadBase = (args: SaveSnapshotArgs): void => {
  const latest = args.existing[0];
  const merged = toSnapshotPayload({
    ...args.payloadBase,
    ...toSnapshotPayload(args.changes ?? {}),
  });
  writeSnapshotMetaAndPayload(args.transaction, latest.ref, latest.id, {
    ...args,
    data: merged,
  });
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
  if (args.mode === "hot") {
    if (args.payloadBase !== undefined) {
      overwriteFromPayloadBase(args);
      return;
    }
    overwriteHotFields(args);
    return;
  }
  createWithRetention(args);
};
