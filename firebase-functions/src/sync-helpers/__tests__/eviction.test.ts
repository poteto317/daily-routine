/** @jest-environment node */
import { selectSubscriptionsToEvict } from "../eviction";

const at = (ms: number) => ({ toMillis: () => ms });
const entries = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    ref: `d${i}`,
    updatedAt: at(1000 + i),
  }));

it("9 件なら何も削除しない", () => {
  expect(selectSubscriptionsToEvict(entries(9))).toEqual([]);
});

it("10 件なら最も古い 1 件を削除する（並び順に依存しない）", () => {
  expect(selectSubscriptionsToEvict(entries(10).reverse())).toEqual(["d0"]);
});

it("大きく超える場合は古い順に削除する", () => {
  expect(selectSubscriptionsToEvict(entries(12))).toEqual(["d0", "d1", "d2"]);
});

it("1 回の削除は古い順に 100 件まで", () => {
  expect(selectSubscriptionsToEvict(entries(150).reverse())).toEqual(
    Array.from({ length: 100 }, (_, i) => `d${i}`),
  );
});

it.each([undefined, null, "2026-01-01", 5])(
  "updatedAt が %p のものは最も古いとみなす",
  (updatedAt) => {
    const list = [...entries(9), { ref: "broken", updatedAt }];
    expect(selectSubscriptionsToEvict(list)).toEqual(["broken"]);
  },
);
