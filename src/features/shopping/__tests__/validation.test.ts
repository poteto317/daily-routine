import { isShoppingList, parseYen, productLink } from "../validation";
import { regular, offer, purchase, weekly } from "../__fixtures__/shopping";

describe("価格と商品URL", () => {
  it.each([
    ["", null],
    ["  ", null],
    ["0", 0],
    ["　３９８ ", 398],
    ["2000", 2000],
    ["1.5", undefined],
    ["-1", undefined],
    ["1e4", undefined],
    ["9007199254740992", undefined],
  ] as const)("金額 %s を判定する", (raw, amount) =>
    expect(parseYen(raw)).toBe(amount),
  );
  it("商品ページのURLを正規化する", () => {
    expect(productLink(" https://example.com/お茶 ")).toBe(
      "https://example.com/%E3%81%8A%E8%8C%B6",
    );
    expect(productLink("http://example.com")).toBe("http://example.com/");
    expect(productLink("")).toBe("");
  });
  it.each([
    "javascript:alert(0)",
    "//example.com",
    "https:/example.com",
    "data:text/plain,hi",
    "https://ex.com\n/x",
    "https://user:x@example.com",
    "https://user@example.com",
    "https://example.com\\@other.com",
  ])("不正なURLを開かない %s", (url) => {
    expect(productLink(url)).toBeNull();
    expect(isShoppingList([{ ...regular, offers: [{ ...offer, url }] }])).toBe(
      false,
    );
  });
});

describe("買い物データの復元前検査", () => {
  it("空配列、完全なデータ、実績なし、0円は有効", () => {
    expect(isShoppingList([])).toBe(true);
    expect(
      isShoppingList([
        regular,
        {
          ...regular,
          id: "w",
          kind: "wish",
          schedule: null,
          purchases: [],
          offers: [],
        },
      ]),
    ).toBe(true);
    for (const amount of [null, 0]) {
      expect(
        isShoppingList([{ ...regular, purchases: [{ ...purchase, amount }] }]),
      ).toBe(true);
    }
  });
  it.each(
    [
      undefined,
      null,
      {},
      [null],
      [regular, regular],
      [regular, { ...regular, id: "b", offers: [] }],
    ].map((value) => ({ value })),
  )("配列不正、品目・購入IDの重複を除外する %#", ({ value }) =>
    expect(isShoppingList(value)).toBe(false),
  );
  it.each([
    { name: " " },
    { id: "" },
    { kind: "other" },
    { kind: "once" },
    { done: true },
    { updatedAt: NaN },
    { schedule: null },
    { schedule: { ...weekly, days: 0 } },
    { schedule: { ...weekly, days: 3651 } },
    { schedule: { ...weekly, due: "2025-02-29" } },
    { schedule: { ...weekly, due: "2025-1-1" } },
    { offers: [offer, offer] },
    { offers: [{ ...offer, amount: 1.01 }] },
    { offers: [{ ...offer, product: "" }] },
    { offers: [{ ...offer, amount: -1 }] },
    { purchases: [purchase, purchase] },
    { purchases: [{ ...purchase, before: null }] },
    { purchases: [{ ...purchase, date: "不明" }] },
    { purchases: [{ ...purchase, amount: Number.MAX_SAFE_INTEGER + 1 }] },
    { purchases: [purchase, { ...purchase, date: "2025-01-02", id: "other" }] },
    { kind: "once", done: true, schedule: null, purchases: [] },
  ])("不正なフィールドを除外する %#", (change) => {
    expect(isShoppingList([{ ...regular, ...change }])).toBe(false);
  });
});
