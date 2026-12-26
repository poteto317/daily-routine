import { applyReceipt } from "../receiptExpense";
import { remainingYen } from "../matching";
import type { Expense } from "@/types/routine";
import {
  milk,
  bread,
  manual,
  partial,
  receipt,
  legacy,
  date,
} from "../__fixtures__/expenses";
const payment = { date, amount: 800, categoryId: "food" };
const month = "2026-12";
const otherMonth = [{ ...manual, date: "2026-11-30", id: "previous" }];
function merge(day: Expense[], ids: string[], input: typeof payment = payment) {
  const data = { expenses: { [month]: day, "2026-11": otherMonth } };
  const before = JSON.stringify(data);
  const next = applyReceipt(data, input, { day, date, ids });
  expect(JSON.stringify(data)).toBe(before);
  expect(next.expenses["2026-11"]).toEqual(otherMonth);
  return next.expenses[month];
}
it("選んだ購入だけを1枚の支払合計に置き換え、未選択や他の月を維持する", () => {
  const rows = merge([milk, bread], ["milk", "bread"]);
  expect(rows.map((e) => e.amount)).toEqual([800]);
  expect(rows[0]).toMatchObject({
    ...payment,
    id: "milk",
    createdAt: milk.createdAt,
    origin: "receipt",
  });
  expect(rows[0].purchaseLinks).toHaveLength(2);
  expect(remainingYen(rows[0])).toBe(BigInt(300));
  expect(merge([milk, bread, manual], ["milk"])).toEqual([
    { ...milk, ...payment, origin: "receipt" },
    bread,
    manual,
  ]);
});
it("値引き後は選んだ品目の合計より低いレシート額でも一度だけ計上する", () => {
  const [merged] = merge(
    [{ ...milk, categoryId: "old" }, bread],
    ["milk", "bread"],
    { date, amount: 450, categoryId: "" },
  );
  expect(merged.amount).toBe(450);
  expect(remainingYen(merged)).toBe(BigInt(-50));
  expect(merged.categoryId).toBeUndefined();
});
it.each([partial, legacy])(
  "既存会計を最優先し、追加取り込みと再撮影でも既存の関連・ID・記録時刻を失わない %#",
  (existing) => {
    const old = {
      ...existing,
      createdAt: "2026-12-01T00:42:00Z",
      usedTime: "09:42",
    };
    for (const ids of [
      [bread.id, old.id],
      [old.id, bread.id],
    ]) {
      const rows = merge([bread, old], ids);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        ...payment,
        id: old.id,
        createdAt: old.createdAt,
        usedTime: old.usedTime,
        origin: "receipt",
      });
      expect(rows[0].purchaseLinks).toEqual(
        expect.arrayContaining([
          ...(old.purchaseLinks ?? []),
          ...bread.purchaseLinks!,
        ]),
      );
      expect(merge(rows, [old.id])).toEqual(rows);
    }
  },
);
it("同じ日に同じ額でも別会計を選べ、初めてのレシートも1件で記録する", () => {
  const rows = merge([receipt], []);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toEqual(receipt);
  expect(rows[1]).toMatchObject({ ...payment, origin: "receipt" });
  expect(rows[1].id).not.toBe(receipt.id);
  expect(merge([], [])).toHaveLength(1);
});
it("確認した日付が違うものや、家計簿から変更された購入を勝手にまとめない", () => {
  expect(() =>
    merge([milk], ["milk"], { ...payment, date: "2026-12-02" }),
  ).toThrow();
  expect(() => merge([{ ...milk, amount: 400 }], ["milk"])).toThrow();
  expect(() =>
    applyReceipt({ expenses: {} }, payment, {
      date,
      day: [milk],
      ids: ["milk"],
    }),
  ).toThrow();
});
