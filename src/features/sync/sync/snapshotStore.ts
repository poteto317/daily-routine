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
import {
  parseStoredMonthKeys,
  splitDailyHistoryFromPayload,
  type StoredMonthKeysResult,
} from "./dailyHistoryFormat";
import {
  getLatestDailyHistoryMonthRef,
  getSnapshotDailyHistoryCollectionRef,
  getSnapshotDailyHistoryMonthRef,
  readMergedDailyHistory,
  readStoredMonthsOrThrow,
} from "./dailyHistoryRefs";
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
 * - 最新の同期データ: users/{uid}（dailyHistory は外し、dailyHistoryMonths: string[] を保持）
 * - 最新の日次履歴: users/{uid}/dailyHistory/{monthKey}（{ entries }）
 * - 履歴メタ: users/{uid}/syncSnapshots/{snapshotId}（dailyHistoryMonths を保持。移行中は親にも data を残す）
 * - 履歴本文: users/{uid}/syncSnapshots/{snapshotId}/payload/main（{ data, dailyHistoryMonths }）
 * - 履歴の日次履歴: users/{uid}/syncSnapshots/{snapshotId}/dailyHistory/{monthKey}（{ entries }）
 *
 * agentApi は dailyHistory を参照・更新しないため META_KEYS は変更しない。
 * agentApi 由来の cold / payloadBase スナップショットではトップレベルに dailyHistoryMonths が付かず、
 * 復元時は dailyHistory を undefined のまま返してローカルを保持する。
 */

type SnapshotMetaFields = {
  uploadedAt: number;
  deviceId: string;
  dailyHistoryMonths?: unknown;
};

type SnapshotPayloadFields = {
  data: SyncPayload;
  dailyHistoryMonths?: unknown;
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
  data: Record<string, unknown>,
  uploadedAt: number,
  deviceId: string,
) => ({
  ...data,
  lastModified: uploadedAt,
  deviceId,
  updatedAt: serverTimestamp(),
});

const parseLatestMonths = (snap: {
  exists: () => boolean;
  data: () => unknown;
}): StoredMonthKeysResult => {
  if (!snap.exists()) return { kind: "missing" };
  return parseStoredMonthKeys(
    (snap.data() as { dailyHistoryMonths?: unknown } | undefined)
      ?.dailyHistoryMonths,
  );
};

const writeLatestWithDailyHistoryDiff = (args: {
  transaction: Transaction;
  userId: string;
  latestRef: ReturnType<typeof getLatestSyncDataRef>;
  basePayload: Record<string, unknown>;
  monthEntries: Map<string, Record<string, unknown>>;
  months: string[];
  previousMonths: readonly string[];
  uploadedAt: number;
  deviceId: string;
}): void => {
  const {
    transaction,
    userId,
    latestRef,
    basePayload,
    monthEntries,
    months,
    previousMonths,
    uploadedAt,
    deviceId,
  } = args;
  const newMonthSet = new Set(months);
  transaction.set(
    latestRef,
    toLatestSyncDoc(
      { ...basePayload, dailyHistoryMonths: months },
      uploadedAt,
      deviceId,
    ),
  );
  for (const [monthKey, entries] of monthEntries) {
    transaction.set(getLatestDailyHistoryMonthRef(userId, monthKey), {
      entries,
    });
  }
  for (const oldMonth of previousMonths) {
    if (!newMonthSet.has(oldMonth)) {
      transaction.delete(getLatestDailyHistoryMonthRef(userId, oldMonth));
    }
  }
};

const readSnapshotDailyHistory = async (args: {
  userId: string;
  snapshotId: string;
  payloadData: SyncPayload;
  payloadFields: SnapshotPayloadFields | undefined;
  meta: SnapshotMetaFields;
}): Promise<{
  data: SyncSnapshot["data"];
  dailyHistoryMonths?: string[];
}> => {
  const { userId, snapshotId, payloadData, payloadFields, meta } = args;
  // payload/main のトップレベル dailyHistoryMonths を優先し、未定義なら親メタを参照する。
  // data 配下の dailyHistoryMonths は agentApi 由来のため参照しない。
  const rawMonths =
    payloadFields && payloadFields.dailyHistoryMonths !== undefined
      ? payloadFields.dailyHistoryMonths
      : meta.dailyHistoryMonths;
  const parsedMonths = readStoredMonthsOrThrow(rawMonths);

  if (parsedMonths.kind !== "valid") {
    return { data: payloadData };
  }
  const dailyHistory = await readMergedDailyHistory(
    getSnapshotDailyHistoryCollectionRef(userId, snapshotId),
    parsedMonths.months,
    { allowEmpty: true },
  );
  return {
    data: { ...payloadData, dailyHistory },
    dailyHistoryMonths: parsedMonths.months,
  };
};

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
      const parsedMonths = parseStoredMonthKeys(fields.dailyHistoryMonths);
      return {
        id: snapshotDoc.id,
        uploadedAt: fields.uploadedAt,
        deviceId: fields.deviceId,
        ...(parsedMonths.kind === "valid"
          ? { dailyHistoryMonths: parsedMonths.months }
          : {}),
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

  const { data, dailyHistoryMonths } = await readSnapshotDailyHistory({
    userId,
    snapshotId,
    payloadData,
    payloadFields,
    meta,
  });

  return {
    id: snapshotDoc.id,
    uploadedAt: meta.uploadedAt,
    deviceId: meta.deviceId,
    ...(dailyHistoryMonths !== undefined ? { dailyHistoryMonths } : {}),
    data,
  };
};

/**
 * アップロードするデータを、最新の同期データ・新しい履歴・各月の dailyHistory として
 * 1 回の要求でまとめて書く。作った履歴の ID を返す。
 * writeBatch は JSON を URL エンコードして送り、日本語のデータでは送信量が 2 倍以上になるので使わない。
 */
export const saveUploadWithSnapshot = async (
  userId: string,
  syncData: SyncData,
  signal: AbortSignal,
): Promise<string> => {
  const snapshotRef = doc(getSyncSnapshotsCollectionRef(userId));
  const latestRef = getLatestSyncDataRef(userId);
  const { lastModified, deviceId } = syncData;
  const payload = createSyncPayload(syncData);
  const { basePayload, monthEntries, months } =
    splitDailyHistoryFromPayload(payload);

  await writeDirectly(async (transaction) => {
    const latestSnap = await transaction.get(latestRef);
    const parsedPrev = parseLatestMonths(latestSnap);
    const previousMonths =
      parsedPrev.kind === "valid" ? parsedPrev.months : [];
    writeLatestWithDailyHistoryDiff({
      transaction,
      userId,
      latestRef,
      basePayload,
      monthEntries,
      months,
      previousMonths,
      uploadedAt: lastModified,
      deviceId,
    });

    // 移行中は親にも data を残す（旧クライアントが nextLatest.data で昇格するため）
    transaction.set(snapshotRef, {
      id: snapshotRef.id,
      uploadedAt: lastModified,
      deviceId,
      data: basePayload,
      dailyHistoryMonths: months,
      updatedAt: serverTimestamp(),
    });
    transaction.set(getSnapshotPayloadRef(userId, snapshotRef.id), {
      data: basePayload,
      dailyHistoryMonths: months,
    });
    for (const [monthKey, entries] of monthEntries) {
      transaction.set(
        getSnapshotDailyHistoryMonthRef(userId, snapshotRef.id, monthKey),
        { entries },
      );
    }
  }, signal);
  return snapshotRef.id;
};

/** 裏で行う整理で、履歴を 1 件削除する（月別 dailyHistory・本文・親を同一バッチ） */
export const deleteSnapshot = async (
  userId: string,
  snapshotId: string,
  dailyHistoryMonths?: readonly string[],
): Promise<void> => {
  // delete は文書が無くても成功する。旧形式の payload 欠落はそのまま通る。
  const batch = writeBatch(getFirestoreInstance());
  deleteSnapshotIn(batch, userId, snapshotId, dailyHistoryMonths);
  await batch.commit();
};

const deleteSnapshotIn = (
  writer: Transaction | WriteBatch,
  userId: string,
  snapshotId: string,
  dailyHistoryMonths?: readonly string[],
): void => {
  if (dailyHistoryMonths) {
    for (const monthKey of dailyHistoryMonths) {
      writer.delete(
        getSnapshotDailyHistoryMonthRef(userId, snapshotId, monthKey),
      );
    }
  }
  writer.delete(getSnapshotPayloadRef(userId, snapshotId));
  writer.delete(getSnapshotRef(userId, snapshotId));
};

/** 利用者の操作で履歴を 1 件削除する。オフラインなら失敗し、後から反映されない */
export const deleteSnapshotDirectly = (
  userId: string,
  snapshotId: string,
  dailyHistoryMonths?: readonly string[],
): Promise<void> =>
  writeDirectly((transaction) =>
    deleteSnapshotIn(transaction, userId, snapshotId, dailyHistoryMonths),
  );

/**
 * 最新の履歴（target）の削除と、最新の同期データ（users/{uid}）の差し替えを、まとめて行う。
 * next があればその内容にし、無ければ最新の同期データと既存の月別 dailyHistory も消す。
 * 日時が target と違うときは、別の端末や API が新しい内容を書いた後なので、同期データに触らない。
 * （target 本体と target 側の月別 dailyHistory は日時不一致でも削除する）
 */
const promoteLatestSnapshot = (args: {
  transaction: Transaction;
  userId: string;
  latestRef: ReturnType<typeof getLatestSyncDataRef>;
  latestData: Record<string, unknown>;
  parsedLatestMonths: StoredMonthKeysResult;
  next: SyncSnapshot | null;
}): void => {
  const {
    transaction,
    userId,
    latestRef,
    latestData,
    parsedLatestMonths,
    next,
  } = args;
  // 削除経路では破損メタで親削除が止まらないようにする
  const latestMonths =
    parsedLatestMonths.kind === "valid" ? parsedLatestMonths.months : [];

  if (!next) {
    for (const oldMonth of latestMonths) {
      transaction.delete(getLatestDailyHistoryMonthRef(userId, oldMonth));
    }
    transaction.delete(latestRef);
    return;
  }

  if (next.data.dailyHistory !== undefined) {
    const { basePayload, monthEntries, months } = splitDailyHistoryFromPayload(
      next.data,
    );
    writeLatestWithDailyHistoryDiff({
      transaction,
      userId,
      latestRef,
      basePayload,
      monthEntries,
      months,
      previousMonths: latestMonths,
      uploadedAt: next.uploadedAt,
      deviceId: next.deviceId,
    });
    return;
  }

  // agentApi 由来など dailyHistory が undefined のときは既存 latest を壊さない
  let preservedHistory: Record<string, unknown> = {};
  if (parsedLatestMonths.kind === "valid") {
    preservedHistory = { dailyHistoryMonths: parsedLatestMonths.months };
  } else if (latestData.dailyHistory !== undefined) {
    preservedHistory = { dailyHistory: latestData.dailyHistory };
  }
  const { dailyHistoryMonths: ignoredMonths, ...nextDataWithoutMonths } =
    next.data as Record<string, unknown>;
  void ignoredMonths;
  transaction.set(
    latestRef,
    toLatestSyncDoc(
      { ...nextDataWithoutMonths, ...preservedHistory },
      next.uploadedAt,
      next.deviceId,
    ),
  );
};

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
      promoteLatestSnapshot({
        transaction,
        userId,
        latestRef,
        latestData: latest.data() as Record<string, unknown>,
        parsedLatestMonths: parseLatestMonths(latest),
        next,
      });
    }
    deleteSnapshotIn(transaction, userId, target.id, target.dailyHistoryMonths);
  }, signal);
