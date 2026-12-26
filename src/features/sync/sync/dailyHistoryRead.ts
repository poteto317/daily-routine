import {
  getDocsFromServer,
  type CollectionReference,
} from "firebase/firestore";
import { FirebaseError } from "@/lib/firebase";
import type { DailyHistory } from "@/types/routine";
import {
  mergeDailyHistoryDocs,
  parseStoredMonthKeys,
  type StoredMonthKeysResult,
} from "./dailyHistoryFormat";
import texts from "../locales/ja.json";

const readStoredMonthsOrThrow = (raw: unknown): StoredMonthKeysResult => {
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
const readMergedDailyHistory = async (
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

/**
 * 保存済みの月一覧を確かめ、新形式なら月別の dailyHistory を読んで data に結合する。
 * 旧形式（月一覧の欠落）は data をそのまま返す。不正な月一覧と月の欠損は例外にする。
 */
export const hydrateDailyHistory = async <T extends object>(args: {
  data: T;
  rawMonths: unknown;
  getCollectionRef: () => CollectionReference;
  signal?: AbortSignal;
  allowEmpty?: boolean;
}): Promise<{
  data: T | (T & { dailyHistory: Record<string, DailyHistory> | undefined });
  months?: string[];
}> => {
  const { data, rawMonths, getCollectionRef, signal, allowEmpty } = args;
  const parsedMonths = readStoredMonthsOrThrow(rawMonths);
  if (parsedMonths.kind !== "valid") return { data };
  const dailyHistory = await readMergedDailyHistory(
    getCollectionRef(),
    parsedMonths.months,
    { signal, allowEmpty },
  );
  return { data: { ...data, dailyHistory }, months: parsedMonths.months };
};
