import { getCurrentUserId, getTodayString } from "@/lib/storage/core";
import { toUtcDate } from "@/lib/dateKeyWeek";
import { isRecord } from "@/lib/isRecord";
import { MAX_DAYS } from "./schedule";
import type { ShoppingItem } from "./types";

const text = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const isYen = (value: unknown) =>
  value === null ||
  (typeof value === "number" && Number.isSafeInteger(value) && value >= 0);

export function parseYen(raw: string): number | null | undefined {
  const digits = raw.trim().normalize("NFKC");
  if (!digits) return null;
  const amount = Number(digits);
  return /^\d+$/.test(digits) && isYen(amount) ? amount : undefined;
}

/** 未入力は空文字、無効なURLは null。表示するときもこの戻り値だけを href に渡す。 */
export function productLink(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "";
  if (!/^https?:\/\/[^/\\]/i.test(value) || /[\\\p{Cc}]/u.test(raw))
    return null;
  try {
    const url = new URL(value);
    return url.username || url.password ? null : url.href;
  } catch {
    return null;
  }
}

export function isDay(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.startsWith("0000")
  )
    return false;
  const date = toUtcDate(value);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export const validDays = (days: number) =>
  Number.isInteger(days) && days >= 1 && days <= MAX_DAYS;

function validSchedule(kind: unknown, value: unknown) {
  if (kind !== "repeat")
    return (kind === "once" || kind === "wish") && value === null;
  return (
    isRecord(value) &&
    typeof value.days === "number" &&
    validDays(value.days) &&
    isDay(value.due) &&
    typeof value.automatic === "boolean" &&
    typeof value.deferred === "boolean"
  );
}

function validProduct(value: unknown): value is Record<string, unknown> {
  return (
    isRecord(value) &&
    text(value.id) &&
    typeof value.product === "string" &&
    typeof value.store === "string" &&
    isYen(value.amount)
  );
}

function validOffers(values: unknown) {
  const ids = new Set<string>();
  return (
    Array.isArray(values) &&
    values.every((offer: unknown) => {
      if (!validProduct(offer) || !text(offer.id) || ids.has(offer.id))
        return false;
      ids.add(offer.id);
      return (
        text(offer.product) &&
        typeof offer.note === "string" &&
        typeof offer.url === "string" &&
        productLink(offer.url) !== null
      );
    })
  );
}

function validHistory(values: unknown, ids: Set<string>) {
  let previous: string | undefined;
  return (
    Array.isArray(values) &&
    values.every((entry: unknown) => {
      if (
        !validProduct(entry) ||
        !text(entry.id) ||
        ids.has(entry.id) ||
        !text(entry.name) ||
        (entry.budget !== undefined &&
          entry.budget !== "pending" &&
          entry.budget !== "posted") ||
        !isDay(entry.date)
      )
        return false;
      if (previous && entry.date > previous) return false;
      previous = entry.date;
      ids.add(entry.id);
      return (
        validSchedule(entry.kind, entry.before) &&
        validSchedule(entry.kind, entry.after)
      );
    })
  );
}

export function isShoppingList(value: unknown): value is ShoppingItem[] {
  const ids = new Set<string>();
  const purchases = new Set<string>();
  return (
    Array.isArray(value) &&
    value.every((item: unknown) => {
      if (!isRecord(item) || !text(item.id) || ids.has(item.id)) return false;
      ids.add(item.id);
      return (
        text(item.name) &&
        typeof item.note === "string" &&
        validSchedule(item.kind, item.schedule) &&
        typeof item.updatedAt === "number" &&
        Number.isSafeInteger(item.updatedAt) &&
        item.updatedAt >= 0 &&
        validOffers(item.offers) &&
        validHistory(item.purchases, purchases) &&
        typeof item.done === "boolean" &&
        (!item.done ||
          (item.kind !== "repeat" &&
            Array.isArray(item.purchases) &&
            item.purchases.length > 0))
      );
    })
  );
}

/** 端末時計を戻しても保存中の実績は読めるよう、復元時だけ最新の購入日を確かめる。 */
export function canRestoreShoppingItems(
  value: unknown,
  today = getTodayString(),
): value is ShoppingItem[] {
  if (!isShoppingList(value)) return false;
  if (value.length && !getCurrentUserId()) return false;
  return value.every(
    ({ purchases }) => !purchases.length || purchases[0].date <= today,
  );
}
