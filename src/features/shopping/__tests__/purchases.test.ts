import { regular, weekly, purchase } from "../__fixtures__/shopping";
import {
  recordPurchase,
  undoLatest,
  priceSummary,
  correctPurchase,
  restoresSchedule,
} from "../purchases";
import { createItem, editItem, reopen } from "../items";

const entry = {
  date: "2025-01-06",
  product: "濃縮ボトル",
  amount: 200,
  store: "スーパー",
};
it("購入時点の内容を保存し、購入日から間隔と次回を更新する", () => {
  const item = recordPurchase(
    { ...regular, schedule: { ...weekly, deferred: true } },
    entry,
  );
  expect(item.done).toBe(false);
  expect(item.schedule).toEqual({ ...weekly, due: "2025-01-12", days: 6 });
  expect(item.purchases[0]).toMatchObject({
    ...entry,
    name: "洗剤",
    kind: "repeat",
    after: item.schedule,
    before: { ...weekly, deferred: true },
  });
  expect(item.purchases[0].id).not.toBe(purchase.id);
  expect(regular.purchases).toEqual([purchase]);
  const renamed = editItem(item, {
    name: "洗剤(新)",
    kind: "wish",
    note: "",
    schedule: null,
  });
  expect(renamed.purchases[0].name).toBe("洗剤");
  expect(renamed.offers).toEqual(regular.offers);
  expect(undoLatest(renamed)).toMatchObject({
    kind: "wish",
    schedule: null,
    purchases: [purchase],
  });
});
it("初回と同日は間隔を維持し、別の履歴として残す", () => {
  const first = recordPurchase({ ...regular, purchases: [] }, entry);
  const second = recordPurchase(first, entry);
  expect(second.schedule).toEqual({ ...weekly, due: "2025-01-13" });
  expect(second.purchases).toHaveLength(2);
  expect(second.purchases[0].id).not.toBe(first.purchases[0].id);
  expect(undoLatest(second)).toEqual(first);
});
it("最新の購入取消は元の予定を戻し、その後の手動変更があれば維持する", () => {
  const item = recordPurchase(regular, entry);
  expect(restoresSchedule(item)).toBe(true);
  expect(undoLatest(item)).toEqual(regular);
  const changed = {
    ...item,
    schedule: { ...weekly, automatic: false, days: 33 },
  };
  expect(restoresSchedule(changed)).toBe(false);
  expect(undoLatest(changed).schedule).toEqual(changed.schedule);
  expect(undoLatest({ ...item, purchases: [] })).toEqual({
    ...item,
    purchases: [],
  });
});
it.each(["once", "wish"] as const)(
  "%sは購入後に非表示にし再開できる",
  (kind) => {
    const item = createItem({ kind, name: "やかん", note: "", schedule: null });
    const bought = recordPurchase(item, entry);
    expect(bought.done).toBe(true);
    expect(bought.purchases[0]).toMatchObject({
      kind,
      before: null,
      after: null,
    });
    expect(reopen(bought)).toEqual({ ...bought, done: false });
    expect(undoLatest(bought)).toEqual(item);
    expect(
      editItem(bought, {
        name: "やかん",
        kind: "repeat",
        schedule: weekly,
        note: "",
      }).done,
    ).toBe(false);
  },
);
it("未入力を除いて0円を含め最終価格、最安値、平均を計算し、後から訂正できる", () => {
  const recorded = recordPurchase(regular, { ...entry, amount: null });
  expect(priceSummary(recorded.purchases)).toEqual({
    latest: 271,
    min: 271,
    average: 271,
  });
  expect(priceSummary([{ ...purchase, amount: null }])).toBeNull();
  const id = recorded.purchases[0].id;
  const corrected = correctPurchase(recorded, id, {
    amount: 0,
    store: "特売店",
  });
  expect(corrected.purchases[0]).toEqual({
    ...recorded.purchases[0],
    amount: 0,
    store: "特売店",
  });
  expect(priceSummary(corrected.purchases)).toEqual({
    latest: 0,
    min: 0,
    average: 136,
  });
  expect(corrected.purchases[1]).toEqual(purchase);
  expect(corrected.schedule).toEqual(recorded.schedule);
});
