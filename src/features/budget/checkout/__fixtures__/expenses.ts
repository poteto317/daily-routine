import type { Expense } from "@/types/routine";
export const date = "2026-12-01";
export function row(
  id: string,
  amount: number,
  origin?: Expense["origin"],
  day = date,
): Expense {
  return {
    id,
    date: day,
    amount,
    origin,
    createdAt: "2026-12-01T01:00:00Z",
    usedTime: "10:00",
    ...(origin === "shopping"
      ? { purchaseLinks: [{ purchaseId: "p-" + id, date: day, amount }] }
      : {}),
  };
}
export const milk = row("milk", 200, "shopping");
export const bread = row("bread", 300, "shopping");
export const receipt = row("receipt", 800, "receipt");
export const partial = { ...receipt, purchaseLinks: milk.purchaseLinks };
export const legacy = row("legacy", 800);
export const manual = row("manual", 800, "manual");
