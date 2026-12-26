import type { DailyHistory } from "@/types/routine";
import type { SyncPayload } from "./types";

export const DAILY_HISTORY_SUBCOLLECTION = "dailyHistory";

const MONTH_KEY_PREFIX_PATTERN = /^\d{4}-\d{2}-/;
const OTHER_MONTH_KEY = "other";

export type StoredMonthKeysResult =
  | { kind: "missing" }
  | { kind: "valid"; months: string[] }
  | { kind: "invalid" };

export type DailyHistoryMonthDoc = {
  id: string;
  entries?: unknown;
};

/** 日付キーから月別ドキュメント ID（YYYY-MM または other）を返す */
export const monthKeyOfDate = (dateKey: string): string =>
  MONTH_KEY_PREFIX_PATTERN.test(dateKey)
    ? dateKey.slice(0, 7)
    : OTHER_MONTH_KEY;

/**
 * payload から dailyHistory を分離し、月別の entries マップと昇順一意の月キー配列を返す。
 * basePayload には dailyHistory キーを含めない。
 */
export const splitDailyHistoryFromPayload = <
  T extends Partial<SyncPayload>,
>(
  payload: T,
): {
  basePayload: Omit<T, "dailyHistory">;
  monthEntries: Map<string, Record<string, DailyHistory>>;
  months: string[];
} => {
  const { dailyHistory, ...basePayload } = payload;
  const monthEntries = new Map<string, Record<string, DailyHistory>>();
  if (dailyHistory && typeof dailyHistory === "object") {
    for (const [dateKey, entry] of Object.entries(dailyHistory)) {
      const monthKey = monthKeyOfDate(dateKey);
      let bucket = monthEntries.get(monthKey);
      if (!bucket) {
        bucket = {};
        monthEntries.set(monthKey, bucket);
      }
      bucket[dateKey] = entry;
    }
  }
  const months = Array.from(monthEntries.keys()).sort();
  return { basePayload, monthEntries, months };
};

const RESERVED_MONTH_DOC_ID_PATTERN = /^__.*__$/;

const isValidMonthDocId = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  !value.includes("/") &&
  value !== "." &&
  value !== ".." &&
  !RESERVED_MONTH_DOC_ID_PATTERN.test(value);

/**
 * Firestore に保存された dailyHistoryMonths を検証して分類する（L-002）。
 * キー未定義のみ missing（旧形式）、非配列や不正要素は invalid として区別する。
 */
export const parseStoredMonthKeys = (raw: unknown): StoredMonthKeysResult => {
  if (raw === undefined) return { kind: "missing" };
  if (!Array.isArray(raw)) return { kind: "invalid" };
  const months: string[] = [];
  for (const item of raw) {
    if (!isValidMonthDocId(item)) {
      return { kind: "invalid" };
    }
    months.push(item);
  }
  return { kind: "valid", months };
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * 期待する全月が揃っており、各ドキュメントの entries が plain object のときだけ
 * マージ結果を返す。1 ヶ月でも欠損・不正なら null を返す（余分な月文書は無視する）。
 */
export const mergeDailyHistoryDocs = (
  expectedMonths: readonly string[],
  docs: ReadonlyArray<DailyHistoryMonthDoc>,
): Record<string, DailyHistory> | null => {
  const docMap = new Map<string, unknown>();
  for (const item of docs) {
    docMap.set(item.id, item.entries);
  }

  const merged: Record<string, DailyHistory> = {};
  for (const monthKey of expectedMonths) {
    if (!docMap.has(monthKey)) return null;
    const entries = docMap.get(monthKey);
    if (!isPlainObject(entries)) return null;
    Object.assign(merged, entries as Record<string, DailyHistory>);
  }
  return merged;
};
