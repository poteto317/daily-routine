import { isRecord } from "@/lib/isRecord";
import type { DailyHistory } from "@/types/routine";
import type { SyncPayload } from "./types";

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

export type DailyHistorySplit<TBase extends object = Record<string, unknown>> =
  {
    basePayload: TBase;
    monthEntries: Map<string, Record<string, DailyHistory>>;
    months: string[];
  };

/**
 * payload から dailyHistory を分離し、月別の entries マップと昇順一意の月キー配列を返す。
 * basePayload には dailyHistory キーを含めない。
 */
export const splitDailyHistoryFromPayload = <T extends Partial<SyncPayload>>(
  payload: T,
): DailyHistorySplit<Omit<T, "dailyHistory">> => {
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

/** 最新の同期データに保存する、dailyHistory を月一覧に置き換えた形 */
export const toMonthlyBaseDoc = <TBase extends object>({
  basePayload,
  months,
}: Pick<DailyHistorySplit<TBase>, "basePayload" | "months">) => ({
  ...basePayload,
  dailyHistoryMonths: months,
});

/** 月別ドキュメントの保存形 */
export const toMonthDoc = (entries: Record<string, DailyHistory>) => ({
  entries,
});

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

/**
 * 書き換え・削除で消す候補になる、保存済みの月。
 * 月一覧が壊れていても書き込みと削除を止めないよう、読めなければ空にする
 */
export const getRemovableMonths = (stored: StoredMonthKeysResult): string[] =>
  stored.kind === "valid" ? stored.months : [];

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
    if (!isRecord(entries)) return null;
    Object.assign(merged, entries as Record<string, DailyHistory>);
  }
  return merged;
};
