import { act, render, fireEvent, screen, within } from "@testing-library/react";
import { getUserScopedKey, setCurrentUserId } from "@/lib/storage/core";
import { regular, weekly, offer } from "../__fixtures__/shopping";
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
it("単発の追加、編集、購入、履歴からの再開、削除の確認", () => {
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
  expect(screen.queryByText("低脂肪乳")).toBeNull();
  click("購入履歴");
  click(/低脂肪乳の詳細/);
  expect(screen.getAllByText("178円").length).toBeGreaterThan(0);
  click("もう一度買う");
  expect(readShoppingItems()[0].done).toBe(false);
  click("品目を削除");
  expect(screen.getByText(/購入履歴も/)).toBeVisible();
  click("キャンセル");
  expect(readShoppingItems()).toHaveLength(1);
  click("品目を削除");
  click("削除する");
  expect(readShoppingItems()).toHaveLength(0);
});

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
  click("最新の購入を取り消す");
  expect(screen.getByText(/購入前の予定に戻/)).toBeVisible();
  click("取り消す");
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
  click("削除する");
  click("この製品を買った");
  expect(screen.getByLabelText("製品名")).toHaveValue("IH式");
  field("購入金額（円）", "11980");
  click("購入を記録");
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
