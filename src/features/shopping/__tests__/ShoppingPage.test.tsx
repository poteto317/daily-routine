import { act, render, fireEvent, screen, within } from "@testing-library/react";
import { getUserScopedKey, setCurrentUserId } from "@/lib/storage/core";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { regular, weekly, offer } from "../__fixtures__/shopping";
import {
  getMonthlyExpenses,
  saveBudgetCategories,
  saveBudgetData,
} from "@/features/budget/storage";
import { row } from "@/features/budget/checkout/__fixtures__/expenses";
import { ShoppingPage } from "../ShoppingPage";
import { readShoppingItems, saveShoppingItems } from "../storage";
import type { ShoppingItem } from "../types";

const wish: ShoppingItem = {
  ...regular,
  id: "w",
  name: "炊飯器",
  kind: "wish",
  schedule: null,
  offers: [],
  purchases: [],
};
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const field = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const now = () => screen.getByRole("button", { name: "買うもの" });
const status = () => screen.getByRole("status");
const refresh = () =>
  act(() => {
    window.dispatchEvent(new Event("storage"));
  });

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2025-01-07T00:15:00+09:00") });
  localStorage.clear();
  clearUndoOffer();
  setCurrentUserId("test");
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  localStorage.clear();
  setCurrentUserId(null);
});

it("初回は空で、Todoの操作は表示しない", () => {
  render(<ShoppingPage />);
  expect(screen.getByText("今買うものはありません")).toBeVisible();
  expect(screen.queryByText(/Todo/)).toBeNull();
  expect(screen.queryByText(/そろそろ買い時/)).toBeNull();
});
it("開いている間に日本時間で日付が変わると買い時の品目だけを提案する", () => {
  jest.setSystemTime(new Date("2025-01-06T14:59:59Z"));
  saveShoppingItems([regular, wish]);
  render(<ShoppingPage />);
  expect(screen.queryByText(/そろそろ買い時/)).toBeNull();
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  expect(screen.getByText(/そろそろ買い時/)).toHaveTextContent("1件");
  expect(screen.getByRole("button", { name: "洗剤の詳細" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "炊飯器の詳細" })).toBeNull();
});
it("単発の追加、編集、購入、履歴からの再開、削除", () => {
  render(<ShoppingPage />);
  expect(now()).toHaveAttribute("aria-pressed", "true");
  click("追加");
  field("品名", "牛乳");
  click("追加する");
  click("牛乳の詳細");
  click("品目を編集");
  field("品名", "低脂肪乳");
  click("変更を保存");
  click("一覧に戻る");
  click("買った");
  field("購入金額（円）", "178");
  click("購入を記録");
  expect(getMonthlyExpenses("2025-01")).toEqual([
    expect.objectContaining({ amount: 178, origin: "shopping" }),
  ]);
  expect(screen.queryByText("低脂肪乳")).toBeNull();
  click("購入履歴");
  click(/低脂肪乳の詳細/);
  expect(screen.getAllByText("178円").length).toBeGreaterThan(0);
  click("もう一度買う");
  expect(readShoppingItems()[0].done).toBe(false);
  click("品目を削除");
  expect(readShoppingItems()).toHaveLength(0);
  expect(getMonthlyExpenses("2025-01")).toHaveLength(1);
});

const undo = () =>
  act(() => {
    getUndoOffer()?.undo();
  });
it("品目を確認なしで削除して一覧に戻り、元に戻すと購入履歴ごと一覧に戻る", () => {
  const confirm = jest.spyOn(window, "confirm");
  saveShoppingItems([regular, wish]);
  render(<ShoppingPage />);
  click("繰り返し");
  click("洗剤の詳細");
  click("品目を削除");
  expect(confirm).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "繰り返し" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "洗剤の詳細" })).toBeNull();
  expect(readShoppingItems()).toEqual([wish]);
  expect(getUndoOffer()?.message).toBe("「洗剤」を削除しました");
  undo();
  expect(screen.getByRole("button", { name: "洗剤の詳細" })).toBeVisible();
  expect(readShoppingItems()).toEqual([regular, wish]);
});
it("製品候補を確認なしで削除し、一覧と行き来した後でも元に戻せる", () => {
  const confirm = jest.spyOn(window, "confirm");
  saveShoppingItems([regular]);
  render(<ShoppingPage />);
  click("繰り返し");
  click("洗剤の詳細");
  click("削除");
  expect(confirm).not.toHaveBeenCalled();
  expect(screen.queryByRole("article", { name: offer.product })).toBeNull();
  expect(readShoppingItems()[0].offers).toEqual([]);
  expect(getUndoOffer()?.message).toBe("「やさしい洗剤」を削除しました");
  click("一覧に戻る");
  click("洗剤の詳細");
  undo();
  expect(screen.getByRole("article", { name: offer.product })).toBeVisible();
  expect(readShoppingItems()).toEqual([regular]);
});
it("削除した後に入力の画面を開くと、元に戻す提案を取り下げて保存できる", () => {
  saveShoppingItems([regular]);
  render(<ShoppingPage />);
  click("繰り返し");
  click("洗剤の詳細");
  click("削除");
  click("品目を編集");
  expect(getUndoOffer()).toBeNull();
  field("品名", "新しい洗剤");
  click("変更を保存");
  expect(readShoppingItems()[0].name).toBe("新しい洗剤");
});
it.each(["品目を削除", "削除"])(
  "「%s」の保存に失敗したら、エラーを出して元に戻す提案は出さない",
  (name) => {
    saveShoppingItems([regular]);
    render(<ShoppingPage />);
    click("繰り返し");
    click("洗剤の詳細");
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw Error("quota");
    });
    click(name);
    expect(screen.getByRole("alert")).toHaveTextContent("保存");
    expect(screen.getByRole("article", { name: offer.product })).toBeVisible();
    expect(readShoppingItems()).toEqual([regular]);
    expect(getUndoOffer()).toBeNull();
  },
);

it("期限の早い順に表示し、見送り後の再提案を新しい期限まで抑える", () => {
  const late = {
    ...regular,
    id: "late",
    name: "せっけん",
    schedule: { ...weekly, due: "2025-01-05" },
    purchases: [],
  };
  saveShoppingItems([regular, late, wish]);
  render(<ShoppingPage />);
  expect(
    screen
      .getAllByRole("button", { name: /の詳細$/ })
      .map((button) => button.getAttribute("aria-label")),
  ).toEqual(["せっけんの詳細", "洗剤の詳細"]);
  const first = screen.getAllByRole("button", { name: "まだ必要ない" })[0];
  fireEvent.click(first);
  fireEvent.click(first);
  expect(status()).toHaveTextContent("7日ごと → 9日ごと");
  expect(screen.queryByRole("button", { name: "せっけんの詳細" })).toBeNull();
  click("繰り返し");
  click("せっけんの詳細");
  expect(screen.getByText(/2025年1月9日/)).toBeInTheDocument();
  click("一覧に戻る");
  expect(screen.getByRole("button", { name: "繰り返し" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  click("買うもの");
  act(() => {
    jest.advanceTimersByTime(48 * 60 * 60 * 1000);
  });
  expect(screen.getByRole("button", { name: "せっけんの詳細" })).toBeVisible();
});

it("最後の見送り後は画面を開き直しても新しい期日まで買うものに出ない", () => {
  saveShoppingItems([regular]);
  const { unmount } = render(<ShoppingPage />);
  click("まだ必要ない");
  expect(status()).toHaveTextContent("洗剤");
  unmount();
  render(<ShoppingPage />);
  expect(screen.getByText("今買うものはありません")).toBeVisible();
  expect(screen.queryByText(/洗剤/)).toBeNull();
  act(() => {
    jest.advanceTimersByTime(2 * 86400000);
  });
  expect(screen.queryByText(/洗剤/)).toBeNull();
  act(() => {
    jest.advanceTimersByTime(86400000);
  });
  expect(screen.getByRole("button", { name: "洗剤の詳細" })).toBeVisible();
});

it("購入日の時点で次回を調整し、訂正と取消が価格履歴に反映される", () => {
  saveShoppingItems([regular]);
  const { unmount } = render(<ShoppingPage />);
  click("買った");
  field("購入金額（円）", "199");
  click("購入を記録");
  expect(status()).toHaveTextContent("7日ごと → 6日ごと");
  const [expense] = getMonthlyExpenses("2025-01");
  expect(expense.amount).toBe(199);
  expect(expense.categoryId).toBeUndefined();
  unmount();
  render(<ShoppingPage />);
  click("繰り返し");
  click("洗剤の詳細");
  expect(screen.getByText("235円")).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole("button", { name: "金額・店を訂正" })[0]);
  field("購入金額（円）", "299");
  field("購入店", "本店");
  click("変更を保存");
  expect(screen.getByText("285円")).toBeInTheDocument();
  expect(getMonthlyExpenses("2025-01")).toEqual([
    expect.objectContaining({ id: expense.id, amount: 299 }),
  ]);
  click("最新の購入を取り消す");
  expect(screen.getByText(/購入前の予定に戻/)).toBeVisible();
  expect(screen.getByText(/家計簿の支出も削除/)).toBeVisible();
  click("取り消す");
  expect(getMonthlyExpenses("2025-01")).toEqual([]);
  expect(readShoppingItems()[0].schedule).toEqual(weekly);
  expect(readShoppingItems()[0].purchases).toHaveLength(1);
});

it("いつか買う品に複数の製品候補を保存し、比較した候補から記録する", () => {
  render(<ShoppingPage />);
  click("いつか買う");
  click("追加");
  field("品名", "炊飯器");
  click("追加する");
  expect(screen.getByRole("heading", { name: "炊飯器" })).toHaveFocus();
  for (const [product, amount] of [
    ["IH式", "13000"],
    ["圧力式", "18000"],
  ]) {
    click("候補を追加");
    field("製品名", product);
    field("予定価格（円）", amount);
    field("購入先", "駅前店");
    field("商品URL", offer.url);
    click("候補を保存");
  }
  const candidate = screen.getByRole("article", { name: "IH式" });
  expect(within(candidate).getByText("13,000円")).toBeVisible();
  const link = within(candidate).getByRole("link");
  expect(link).toHaveAttribute("href", offer.url);
  expect(link).toHaveAttribute("rel", expect.stringContaining("noreferrer"));
  fireEvent.click(
    within(screen.getByRole("article", { name: "圧力式" })).getByRole(
      "button",
      { name: "編集" },
    ),
  );
  field("製品名", "圧力IH");
  click("候補を保存");
  fireEvent.click(
    within(screen.getByRole("article", { name: "圧力IH" })).getByRole(
      "button",
      { name: "削除" },
    ),
  );
  click("この製品を買った");
  expect(screen.getByLabelText("製品名")).toHaveValue("IH式");
  expect(getMonthlyExpenses("2025-01")).toHaveLength(0);
  field("購入金額（円）", "11980");
  click("購入を記録");
  expect(getMonthlyExpenses("2025-01")).toEqual([
    expect.objectContaining({ amount: 11980 }),
  ]);
  expect(readShoppingItems()[0]).toMatchObject({
    done: true,
    offers: [{ product: "IH式", amount: 13000 }],
    purchases: [{ product: "IH式", store: "駅前店", amount: 11980 }],
  });
});

it("連続の見送りで書き込みに失敗したら前の成功表示を消し、失敗分の予定を保つ", () => {
  const second = {
    ...regular,
    id: "second",
    name: "せっけん",
    schedule: { ...weekly, due: "2025-01-06" },
    purchases: [],
  };
  saveShoppingItems([regular, second]);
  render(<ShoppingPage />);
  fireEvent.click(screen.getAllByRole("button", { name: "まだ必要ない" })[0]);
  expect(status()).toHaveTextContent("せっけん");
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("quota");
  });
  click("まだ必要ない");
  expect(screen.getByRole("alert")).toHaveTextContent("保存");
  expect(screen.getByRole("status", { hidden: true })).toBeEmptyDOMElement();
  expect(readShoppingItems()[0]).toEqual(regular);
  expect(screen.getByRole("button", { name: "洗剤の詳細" })).toBeVisible();
});

it("保存失敗時も下書きを残し、再試行できる", () => {
  render(<ShoppingPage />);
  click("追加");
  field("品名", "タオル");
  const spy = jest
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw Error("quota");
    });
  click("追加する");
  expect(screen.getByRole("alert")).toHaveTextContent("保存");
  expect(screen.getByLabelText("品名")).toHaveValue("タオル");
  spy.mockRestore();
  click("追加する");
  expect(readShoppingItems()).toHaveLength(1);
});

it("他タブの変更は古いフォームから上書きしない。ユーザー切替で下書きを消す", () => {
  saveShoppingItems([regular]);
  render(<ShoppingPage />);
  click("洗剤の詳細");
  click("品目を編集");
  field("品名", "洗剤のメモ");
  act(() => saveShoppingItems([{ ...regular, name: "洗剤セット" }]));
  click("変更を保存");
  expect(screen.getByRole("alert")).toHaveTextContent("変わりました");
  expect(readShoppingItems()[0].name).toBe("洗剤セット");
  setCurrentUserId("another");
  refresh();
  expect(screen.queryByLabelText("品名")).toBeNull();
  expect(screen.queryByText(/洗剤/)).toBeNull();
  expect(readShoppingItems()).toEqual([]);
});
it("壊れた内容を品目なしとして扱わない", () => {
  localStorage.setItem(getUserScopedKey("shopping-items"), "broken");
  render(<ShoppingPage />);
  expect(screen.getByRole("alert")).toHaveTextContent("読み込めません");
  expect(screen.queryByRole("button", { name: "追加" })).toBeNull();
});

const purchaseDay = "2025-01-07";
const storeReceipt = {
  ...row("scan", 498, "receipt"),
  date: purchaseDay,
  categoryId: "daily",
};
const food = { id: "food", name: "食品", createdAt: storeReceipt.createdAt };
const categoryLabel = "家計簿のカテゴリ（任意）";
const expenses = () => getMonthlyExpenses("2025-01");
function openPurchase() {
  saveShoppingItems([{ ...regular, purchases: [] }]);
  saveBudgetCategories([food]);
  render(<ShoppingPage />);
  click("買った");
}
it.each(["", "0"])(
  "%s で記録した後の金額入力で、任意カテゴリを購入日に保存する",
  (initial) => {
    openPurchase();
    field("購入日", "2024-12-31");
    field("購入金額（円）", initial);
    click("購入を記録");
    expect(getMonthlyExpenses("2024-12")).toEqual([]);
    click("繰り返し");
    click("洗剤の詳細");
    click("金額・店を訂正");
    field("購入金額（円）", "４９８");
    field(categoryLabel, "food");
    click("変更を保存");
    expect(getMonthlyExpenses("2024-12")).toEqual([
      expect.objectContaining({
        amount: 498,
        date: "2024-12-31",
        categoryId: "food",
      }),
    ]);
    expect(expenses()).toEqual([]);
    expect(readShoppingItems()[0].purchases[0]).not.toHaveProperty("review");
  },
);
it("先に撮ったレシートに同額の購入を含め、取り消し後も支出を残す", () => {
  saveBudgetData({ expenses: { "2025-01": [storeReceipt] } });
  openPurchase();
  field("購入金額（円）", "498");
  expect(screen.getByRole("radio", { name: /レシート/ })).toBeChecked();
  expect(screen.queryByLabelText(categoryLabel)).toBeNull();
  click("購入を記録");
  const [item] = readShoppingItems();
  expect(expenses()).toEqual([
    {
      ...storeReceipt,
      purchaseLinks: [
        { purchaseId: item.purchases[0].id, date: purchaseDay, amount: 498 },
      ],
    },
  ]);
  expect(status()).toHaveTextContent("登録済みの支出にまとめました");
  click("繰り返し");
  click("洗剤の詳細");
  click("最新の購入を取り消す");
  expect(screen.getByText(/家計簿の支払合計は変わりません/)).toBeVisible();
  click("取り消す");
  expect(expenses()).toEqual([{ ...storeReceipt, purchaseLinks: [] }]);
});
it("候補が複数のときは選択を必須にし、別会計なら新しい支出のカテゴリを選べる", () => {
  const candidates = [storeReceipt, { ...storeReceipt, id: "second" }];
  saveBudgetData({ expenses: { "2025-01": candidates } });
  openPurchase();
  field("購入金額（円）", "498");
  click("購入を記録");
  expect(screen.getByRole("alert")).toHaveTextContent("別の会計");
  expect(readShoppingItems()[0].purchases).toHaveLength(0);
  fireEvent.click(screen.getByLabelText("別の会計として登録"));
  field(categoryLabel, "food");
  click("購入を記録");
  expect(expenses()).toEqual([
    ...candidates,
    expect.objectContaining({
      origin: "shopping",
      amount: 498,
      categoryId: "food",
    }),
  ]);
});
it("購入直前にカテゴリが変わったら入力を破棄せず止める", () => {
  openPurchase();
  field("購入金額（円）", "250");
  field(categoryLabel, "food");
  saveBudgetCategories([]);
  click("購入を記録");
  expect(screen.getByRole("alert")).toHaveTextContent("カテゴリ");
  expect(screen.getByLabelText("購入金額（円）")).toHaveValue("250");
  expect(expenses()).toEqual([]);
  expect(readShoppingItems()[0].purchases).toHaveLength(0);
});
it("連携前の購入は金額を訂正しても支出にしない", () => {
  saveShoppingItems([regular]);
  render(<ShoppingPage />);
  click("洗剤の詳細");
  click("金額・店を訂正");
  expect(screen.getByText(/連携開始前/)).toBeVisible();
  field("購入金額（円）", "210");
  click("変更を保存");
  expect(expenses()).toHaveLength(0);
});

it("カテゴリに不正な要素や重複IDがあっても有効な候補だけを表示し、未分類を選べる", () => {
  saveShoppingItems([{ ...regular, purchases: [] }]);
  const key = getUserScopedKey("budget-categories", "test");
  const raw = JSON.stringify([
    null,
    { id: "bad", name: {} },
    food,
    { ...food, name: "別の名前" },
    { ...food, id: "other", name: "日用品" },
  ]);
  localStorage.setItem(key, raw);
  render(<ShoppingPage />);
  click("買った");
  field("購入金額（円）", "220");
  const choices = within(screen.getByLabelText(categoryLabel)).getAllByRole(
    "option",
  );
  expect(choices.map((option) => option.textContent)).toEqual([
    "未分類",
    "日用品",
  ]);
  click("購入を記録");
  expect(expenses()).toHaveLength(1);
  expect(expenses()[0].categoryId).toBeUndefined();
  expect(localStorage.getItem(key)).toBe(raw);
});

it.each(["rename", "remove", "create"])(
  "選択したレシートのカテゴリ情報が変わったら購入も支出も変更しない %s",
  (change) => {
    const initial = {
      ...storeReceipt,
      categoryId: change === "create" ? "daily" : food.id,
    };
    saveBudgetData({ expenses: { "2025-01": [initial] } });
    openPurchase();
    field("購入金額（円）", "498");
    expect(screen.getByRole("radio", { name: /レシート/ })).toBeChecked();
    saveBudgetCategories(
      change === "remove"
        ? []
        : [{ ...food, id: initial.categoryId, name: "別名" }],
    );
    click("購入を記録");
    expect(readShoppingItems()[0].purchases).toHaveLength(0);
    expect(expenses()).toEqual([initial]);
    expect(screen.getByRole("alert")).toHaveTextContent("カテゴリ");
  },
);

it("外部から日付だけ変更されたレシートの割当を持ち越さず、新しい日の購入を1件にまとめる", () => {
  const moved = {
    ...storeReceipt,
    categoryId: food.id,
    purchaseLinks: [
      { purchaseId: "other-day", amount: 498, date: "2025-01-06" },
    ],
  };
  saveBudgetData({ expenses: { "2025-01": [moved] } });
  openPurchase();
  field("購入金額（円）", "498");
  expect(screen.getByRole("radio", { name: /レシート/ })).toBeChecked();
  click("購入を記録");
  const id = readShoppingItems()[0].purchases[0].id;
  expect(expenses()).toEqual([
    {
      ...moved,
      purchaseLinks: [{ purchaseId: id, amount: 498, date: purchaseDay }],
    },
  ]);
});
