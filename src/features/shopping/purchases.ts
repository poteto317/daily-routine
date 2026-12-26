import { generateId } from "@/lib/storage/core";
import { afterPurchase } from "./schedule";
import type { Purchase, PurchaseInput, ShoppingItem } from "./types";

export function recordPurchase(
  item: ShoppingItem,
  entry: PurchaseInput,
): ShoppingItem {
  const { schedule: before, name, kind, purchases } = item;
  const after = before
    ? afterPurchase(before, entry.date, purchases[0]?.date)
    : null;
  const purchase: Purchase = {
    ...entry,
    id: generateId("purchase"),
    name,
    kind,
    before,
    after,
  };
  return {
    ...item,
    schedule: after,
    done: kind !== "repeat",
    purchases: [purchase, ...purchases],
  };
}

export function correctPurchase(
  item: ShoppingItem,
  id: string,
  change: Pick<Purchase, "amount" | "store">,
): ShoppingItem {
  return {
    ...item,
    purchases: item.purchases.map((p) =>
      p.id === id ? { ...p, ...change } : p,
    ),
  };
}

export function restoresSchedule({
  schedule,
  purchases,
}: ShoppingItem): boolean {
  const after = purchases[0]?.after;
  return (
    !!schedule &&
    !!after &&
    schedule.days === after.days &&
    schedule.due === after.due &&
    schedule.automatic === after.automatic &&
    schedule.deferred === after.deferred
  );
}

export function undoLatest(item: ShoppingItem): ShoppingItem {
  const [latest, ...rest] = item.purchases;
  if (!latest) return item;
  return {
    ...item,
    done: false,
    purchases: rest,
    schedule: restoresSchedule(item) ? latest.before : item.schedule,
  };
}

export function priceSummary(purchases: Purchase[]) {
  const amounts = purchases
    .map((p) => p.amount)
    .filter((amount) => amount !== null);
  if (!amounts.length) return null;
  // 個々の価格が安全な整数でも、合計は安全な範囲を超えうる。
  const total = amounts.reduce(
    (sum, amount) => sum + BigInt(amount),
    BigInt(0),
  );
  const count = BigInt(amounts.length);
  return {
    latest: amounts[0],
    min: amounts.reduce((a, b) => Math.min(a, b)),
    average: Number((total + count / BigInt(2)) / count),
  };
}
