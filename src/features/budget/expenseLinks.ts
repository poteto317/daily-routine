import type { Expense } from "@/types/routine";

/** 外部から支出だけを訂正した場合にも、購入日が違う割当は持ち越さない。 */
export function reconcileExpenseLinks(expense: Expense): Expense {
  if (!Array.isArray(expense?.purchaseLinks)) return expense;
  const links = expense.purchaseLinks.filter(
    (link) => link?.date === expense.date,
  );
  const detached =
    expense.origin === "shopping" &&
    (links.length !== 1 || links[0].amount !== expense.amount);
  if (!detached && links.length === expense.purchaseLinks.length)
    return expense;

  const result = { ...expense };
  if (detached) result.origin = "manual";
  if (detached || !links.length) delete result.purchaseLinks;
  else result.purchaseLinks = links;
  return result;
}
