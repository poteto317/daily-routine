import {
  collection,
  doc,
  getDocsFromServer,
  type CollectionReference,
} from "firebase/firestore";
import { FirebaseError } from "@/lib/firebase";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import type { DailyHistory } from "@/types/routine";
import {
  DAILY_HISTORY_SUBCOLLECTION,
  mergeDailyHistoryDocs,
  parseStoredMonthKeys,
  type StoredMonthKeysResult,
} from "./dailyHistoryFormat";
import texts from "../locales/ja.json";

export const getLatestDailyHistoryCollectionRef = (userId: string) =>
  collection(
    getFirestoreInstance(),
    "users",
    userId,
    DAILY_HISTORY_SUBCOLLECTION,
  );

export const getLatestDailyHistoryMonthRef = (
  userId: string,
  monthKey: string,
) => doc(getLatestDailyHistoryCollectionRef(userId), monthKey);

export const getSnapshotDailyHistoryCollectionRef = (
  userId: string,
  snapshotId: string,
) =>
  collection(
    getFirestoreInstance(),
    "users",
    userId,
    "syncSnapshots",
    snapshotId,
    DAILY_HISTORY_SUBCOLLECTION,
  );

export const getSnapshotDailyHistoryMonthRef = (
  userId: string,
  snapshotId: string,
  monthKey: string,
) => doc(getSnapshotDailyHistoryCollectionRef(userId, snapshotId), monthKey);

export const readStoredMonthsOrThrow = (raw: unknown): StoredMonthKeysResult => {
  const parsed = parseStoredMonthKeys(raw);
  if (parsed.kind === "invalid") {
    throw new FirebaseError(
      texts.syncError.downloadFailed,
      "daily-history-invalid",
    );
  }
  return parsed;
};

/**
 * 月別サブコレクションをサーバーから読み込み、期待する全月が揃っていればマージして返す。
 * allowEmpty が true かつコレクションが空なら undefined を返す（agentApi 由来スナップショット保護）。
 */
export const readMergedDailyHistory = async (
  collectionRef: CollectionReference,
  expectedMonths: readonly string[],
  options?: { signal?: AbortSignal; allowEmpty?: boolean },
): Promise<Record<string, DailyHistory> | undefined> => {
  if (expectedMonths.length === 0) return {};
  const monthSnap = await getDocsFromServer(collectionRef);
  options?.signal?.throwIfAborted();
  if (options?.allowEmpty && monthSnap.empty) {
    return undefined;
  }
  if (monthSnap.docs.some((monthDoc) => monthDoc.metadata.hasPendingWrites)) {
    throw new FirebaseError(texts.syncError.downloadFailed, "pending-writes");
  }
  const merged = mergeDailyHistoryDocs(
    expectedMonths,
    monthSnap.docs.map((monthDoc) => ({
      id: monthDoc.id,
      entries: (monthDoc.data() as { entries?: unknown }).entries,
    })),
  );
  if (!merged) {
    throw new FirebaseError(
      texts.syncError.downloadFailed,
      "daily-history-incomplete",
    );
  }
  return merged;
};
