import { matchExpenses, selectedExpenses, remainingYen } from "../matching";
import {
  date,
  row,
  milk,
  bread,
  receipt,
  partial,
  legacy,
  manual,
} from "../__fixtures__/expenses";

it("同日の単独購入は全て候補にし、同額が1件だけならそれを選ぶ", () => {
  const rows = [milk, bread, manual, receipt, legacy];
  expect(matchExpenses("receipt", rows, 200)).toEqual({
    candidates: [milk, bread],
    suggested: ["milk"],
  });
  expect(matchExpenses("receipt", rows, 500).suggested).toBeNull();
  expect(
    matchExpenses("receipt", [milk, row("other", 200, "shopping")], 200)
      .suggested,
  ).toBeNull();
  expect(matchExpenses("receipt", [manual], 800).suggested).toEqual([]);
});
it("購入と購入はまとめず、手動支出は対象外、未使用の同額レシートは自動で選択する", () => {
  expect(matchExpenses("purchase", [milk, manual, bread], 200)).toEqual({
    candidates: [],
    suggested: [],
  });
  expect(matchExpenses("purchase", [legacy], 800).suggested).toEqual([
    "legacy",
  ]);
  expect(matchExpenses("purchase", [receipt, manual], 800).suggested).toEqual([
    "receipt",
  ]);
  expect(
    matchExpenses("purchase", [receipt, legacy], 800).suggested,
  ).toBeNull();
  expect(matchExpenses("purchase", [legacy], 200).suggested).toBeNull();
  expect(matchExpenses("purchase", [legacy], 900).suggested).toEqual([]);
  expect(matchExpenses("purchase", [receipt], 900).suggested).toBeNull();
});
it("部分割当の総額・残額一致は確認し、使い切ったレシートへは追加しない。再撮影では総額を照合する", () => {
  expect(remainingYen(partial)).toBe(BigInt(600));
  for (const amount of [800, 600])
    expect(matchExpenses("purchase", [partial], amount)).toEqual({
      candidates: [partial],
      suggested: null,
    });
  const full = { ...partial, amount: 200 };
  expect(matchExpenses("purchase", [full], 200).candidates).toEqual([]);
  expect(matchExpenses("receipt", [full], 200).suggested).toEqual(["receipt"]);
});
it("小数・0円・安全範囲を超える金額は照合から外す", () => {
  const rows = [
    row("fraction", 1200.5, "receipt"),
    row("zero", 0),
    row("tooBig", Number.MAX_SAFE_INTEGER + 1),
  ];
  expect(matchExpenses("purchase", rows, 200).candidates).toEqual([]);
  const huge = Number.MAX_SAFE_INTEGER;
  expect(
    remainingYen({
      ...receipt,
      amount: huge,
      purchaseLinks: [
        { purchaseId: "p1", date, amount: huge },
        { purchaseId: "p2", date, amount: huge },
      ],
    }),
  ).toBe(-BigInt(huge));
});
it("選択した単独購入と1件以内の既存会計だけを許可する", () => {
  const day = [milk, bread, receipt, legacy, manual];
  const resolve = (ids: string[]) =>
    selectedExpenses("receipt", { date, day, ids }, 800);
  expect(resolve(["bread", "receipt", "milk"])).toEqual([milk, bread, receipt]);
  expect(resolve([])).toEqual([]);
  for (const ids of [
    ["receipt", "legacy"],
    ["milk", "milk"],
    ["manual"],
    ["absent"],
  ])
    expect(() => resolve(ids)).toThrow();
  expect(() =>
    selectedExpenses("purchase", { date, day, ids: ["milk"] }, 200),
  ).toThrow();
  expect(() =>
    selectedExpenses(
      "purchase",
      { date, day, ids: ["legacy", "receipt"] },
      800,
    ),
  ).toThrow();
});
