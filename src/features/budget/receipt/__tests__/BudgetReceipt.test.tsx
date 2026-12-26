import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { onAuthStateChanged } from "firebase/auth";
import { isAppCheckReady } from "@/lib/firebase";
import { setCurrentUserId } from "@/lib/storage/core";
import { preparePhoto } from "@/lib/photo/preparePhoto";
import { getMonthlyExpenses, saveBudgetCategories } from "../../storage";
import * as storage from "../../storageData";
import { row } from "../../checkout/__fixtures__/expenses";
import { createExpenseCategories } from "../../__tests__/budgetFixtures";
import { BudgetPage } from "../../BudgetPage";
import { BudgetReceipt } from "../BudgetReceipt";
import { scanReceipt } from "../scanReceipt";

const mockAuth = { currentUser: { uid: "a", isAnonymous: false } };
jest.mock("firebase/auth", () => ({ onAuthStateChanged: jest.fn() }));
jest.mock("@/lib/firebase", () => ({
  isFirebaseConfigured: true,
  getAuthInstance: () => mockAuth,
  isAppCheckReady: jest.fn(),
}));
jest.mock("@/lib/photo/preparePhoto", () => ({ preparePhoto: jest.fn() }));
jest.mock("../scanReceipt", () => ({ scanReceipt: jest.fn() }));
jest.mock("@/features/routine/pages/NavigationContext", () => ({
  useNavigationContext: () => jest.fn(),
}));

const scan = jest.mocked(scanReceipt);
const prepare = jest.mocked(preparePhoto);
const saved = jest.fn();
const categories = createExpenseCategories();
const draft = { date: "2024-02-29", amount: "1570", categoryId: "cat-lunch" };
const file = new File(["receipt"], "receipt.jpg", { type: "image/jpeg" });
const choose = (label = "レシートを撮る") =>
  fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } });
const confirm = () => screen.getByRole("button", { name: "この内容で登録" });
const review = () => screen.findByLabelText("購入日");
const open = () => render(<BudgetReceipt month="2024-02" onSaved={saved} />);
const expenses = () => getMonthlyExpenses("2024-02");
let notify: (user: typeof mockAuth.currentUser | null) => void;
beforeEach(() => {
  jest.clearAllMocks();
  setCurrentUserId("a");
  mockAuth.currentUser = { uid: "a", isAnonymous: false };
  (onAuthStateChanged as jest.Mock).mockImplementation((_, cb) => {
    notify = cb;
    cb(mockAuth.currentUser);
    return () => {};
  });
  jest.mocked(isAppCheckReady).mockReturnValue(true);
  prepare.mockResolvedValue("QUJD");
  scan.mockResolvedValue(draft);
  saveBudgetCategories(categories);
});
afterEach(() => {
  jest.restoreAllMocks();
  setCurrentUserId(null);
  localStorage.clear();
});

it("写真の送信先を明示し、背面カメラと画像選択の両方を提供する", () => {
  open();
  expect(screen.getByText(/Anthropic/)).toHaveTextContent("カテゴリ名");
  expect(screen.getByLabelText("レシートを撮る")).toHaveAttribute(
    "capture",
    "environment",
  );
  expect(screen.getByLabelText("画像を選択")).not.toHaveAttribute("capture");
  expect(screen.getByLabelText("画像を選択")).toHaveAttribute(
    "accept",
    "image/*",
  );
});

it("解析時点では保存せず、修正後の支出だけを1件、該当月の一覧に反映する", async () => {
  render(<BudgetPage />);
  choose();
  const date = await review();
  expect(
    screen.getByRole("group", { name: "読み取り内容を確認" }),
  ).toBeInTheDocument();
  expect(date).toHaveValue("2024-02-29");
  expect(screen.getByLabelText("支払合計（円）")).toHaveValue("1570");
  expect(screen.getByLabelText("カテゴリ（任意）")).toHaveValue("cat-lunch");
  expect(expenses()).toEqual([]);
  fireEvent.change(date, { target: { value: "2024-02-20" } });
  fireEvent.change(screen.getByLabelText("支払合計（円）"), {
    target: { value: "2100" },
  });
  fireEvent.change(screen.getByLabelText("カテゴリ（任意）"), {
    target: { value: "cat-book" },
  });
  const button = confirm();
  fireEvent.click(button);
  fireEvent.click(button);
  expect(expenses()).toEqual([
    expect.objectContaining({
      date: "2024-02-20",
      amount: 2100,
      categoryId: "cat-book",
    }),
  ]);
  expect(
    screen.getByRole("heading", { name: /2024年\s*2月/ }),
  ).toBeInTheDocument();
  expect(screen.getByText(/書籍/)).toBeInTheDocument();
  expect(screen.getByText("支出を1件登録しました。")).toBeInTheDocument();
  expect(screen.queryByLabelText("購入日")).not.toBeInTheDocument();
});

it("未判読の必須項目を補って未分類で登録できる", async () => {
  saveBudgetCategories([]);
  scan.mockResolvedValueOnce({ date: "", amount: "", categoryId: "" });
  open();
  choose("画像を選択");
  const date = await review();
  expect(confirm()).toBeDisabled();
  fireEvent.change(date, { target: { value: "2024-02-01" } });
  const amount = screen.getByLabelText("支払合計（円）");
  fireEvent.change(amount, { target: { value: "0" } });
  expect(confirm()).toBeDisabled();
  fireEvent.change(amount, { target: { value: "500" } });
  fireEvent.click(confirm());
  expect(expenses()[0].categoryId).toBeUndefined();
  expect(saved).toHaveBeenCalledWith("2024-02-01");
});

it("保存できなければ修正内容を残して再試行できる", async () => {
  jest.spyOn(storage, "saveBudgetData").mockReturnValueOnce(false);
  open();
  choose();
  await review();
  fireEvent.click(confirm());
  expect(screen.getByRole("alert")).toHaveTextContent("保存できませんでした");
  expect(saved).not.toHaveBeenCalled();
  fireEvent.click(confirm());
  expect(saved).toHaveBeenCalledTimes(1);
  expect(expenses()).toHaveLength(1);
});

it("登録前にカテゴリが変わっていたら選び直してもらう", async () => {
  open();
  choose();
  await review();
  saveBudgetCategories([{ ...categories[0], name: "外食" }]);
  fireEvent.click(confirm());
  expect(expenses()).toEqual([]);
  expect(screen.getByRole("alert")).toHaveTextContent("カテゴリ");
  expect(confirm()).toBeDisabled();
  expect(screen.getByLabelText("カテゴリ（任意）")).toHaveDisplayValue(
    "選び直してください",
  );
  fireEvent.change(screen.getByLabelText("カテゴリ（任意）"), {
    target: { value: "cat-lunch" },
  });
  fireEvent.click(confirm());
  expect(expenses()[0]?.categoryId).toBe("cat-lunch");
});

it("カテゴリ削除直後の連打では保存せず、未分類を選び直せば1件だけ登録する", async () => {
  open();
  choose();
  await review();
  saveBudgetCategories([]);
  fireEvent.click(confirm());
  fireEvent.click(confirm());
  expect(expenses()).toEqual([]);
  expect(confirm()).toBeDisabled();
  fireEvent.change(screen.getByLabelText("カテゴリ（任意）"), {
    target: { value: "" },
  });
  expect(confirm()).toBeEnabled();
  fireEvent.click(confirm());
  expect(expenses()).toHaveLength(1);
  expect(expenses()[0].categoryId).toBeUndefined();
});

it("レシートの読み取りと確認には安全に選べるカテゴリだけを使う", async () => {
  const [lunch, book] = categories;
  const invalid = [
    null,
    { ...book, name: {} },
    lunch,
    book,
  ] as unknown as typeof categories;
  saveBudgetCategories(invalid);
  open();
  choose();
  await review();
  expect(scan).toHaveBeenCalledWith("QUJD", [lunch], expect.anything());
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
    "未分類",
    lunch.name,
  ]);
  expect(expenses()).toEqual([]);
});

it("読み取り中に削除されたカテゴリは選択しない", async () => {
  scan.mockImplementationOnce(async () => {
    saveBudgetCategories([categories[1]]);
    return draft;
  });
  open();
  choose();
  await review();
  expect(screen.getByLabelText("カテゴリ（任意）")).toHaveValue("");
  fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
  expect(expenses()).toEqual([]);
});

it("中止後に遅れて届いた結果では新しい写真を上書きしない", async () => {
  let finish!: (value: typeof draft) => void;
  scan.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  open();
  choose();
  await waitFor(() => expect(scan).toHaveBeenCalledTimes(1));
  const signal = scan.mock.calls[0][2];
  fireEvent.click(screen.getByRole("button", { name: "中止" }));
  expect(signal.aborted).toBe(true);
  choose();
  await review();
  await act(async () => finish({ ...draft, amount: "999" }));
  expect(screen.getByLabelText("支払合計（円）")).toHaveValue("1570");
  expect(scan).toHaveBeenCalledTimes(2);
});

it.each(["➕", "次月 →"])("別操作 %s で読み取りを破棄する", async (label) => {
  scan.mockImplementationOnce(() => new Promise(() => {}));
  render(<BudgetPage />);
  choose();
  await waitFor(() => expect(scan).toHaveBeenCalled());
  fireEvent.click(screen.getByRole("button", { name: label }));
  expect(scan.mock.calls[0][2].aborted).toBe(true);
});

it("A→B→A でも同じ読み取りは継続しない", async () => {
  scan.mockImplementationOnce(() => new Promise(() => {}));
  open();
  choose();
  await waitFor(() => expect(scan).toHaveBeenCalled());
  act(() => {
    notify({ uid: "b", isAnonymous: false });
    notify(mockAuth.currentUser);
  });
  expect(scan.mock.calls[0][2].aborted).toBe(true);
  expect(screen.queryByLabelText("購入日")).not.toBeInTheDocument();
});

it.each(["before", "after", "save"])(
  "認証と保存先のずれを検出して中断 %s",
  async (when) => {
    if (when === "before")
      prepare.mockImplementationOnce(async () => {
        setCurrentUserId("b");
        return "photo";
      });
    if (when === "after")
      scan.mockImplementationOnce(async () => {
        setCurrentUserId("b");
        return draft;
      });
    open();
    choose();
    if (when === "save") {
      await review();
      setCurrentUserId("b");
      fireEvent.click(confirm());
    }
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("ログイン"),
    );
    expect(screen.queryByLabelText("購入日")).not.toBeInTheDocument();
    if (when === "before") expect(scan).not.toHaveBeenCalled();
    expect(expenses()).toEqual([]);
    expect(saved).not.toHaveBeenCalled();
  },
);

it("レシート以外の画像や上限到達から手入力へ移れる", async () => {
  scan
    .mockResolvedValueOnce(null)
    .mockRejectedValueOnce({ code: "functions/resource-exhausted" });
  render(<BudgetPage />);
  choose();
  expect(await screen.findByRole("alert")).toHaveTextContent("レシート1枚");
  choose();
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("上限"),
  );
  fireEvent.click(screen.getByRole("button", { name: "➕" }));
  expect(screen.getByText("支出を記録")).toBeInTheDocument();
  expect(expenses()).toEqual([]);
});

it("App Check 未設定・匿名時には写真を送らない", () => {
  jest.mocked(isAppCheckReady).mockReturnValue(false);
  open();
  expect(screen.queryByLabelText("レシートを撮る")).not.toBeInTheDocument();
  jest.mocked(isAppCheckReady).mockReturnValue(true);
  act(() => notify({ uid: "a", isAnonymous: true }));
  expect(screen.queryByLabelText("レシートを撮る")).not.toBeInTheDocument();
  expect(scan).not.toHaveBeenCalled();
});

const same = {
  ...row("only", 1570, "shopping", draft.date),
  categoryId: "cat-book",
};
it("購入済みの同日同額1件をそのまま確定しても支出は増えず、レシートのカテゴリを採用する", async () => {
  storage.saveBudgetData({ expenses: { "2024-02": [same] } });
  render(<BudgetPage />);
  choose();
  await review();
  expect(screen.getByLabelText(/買い物リスト/)).toBeChecked();
  const button = confirm();
  fireEvent.click(button);
  fireEvent.click(button);
  expect(expenses()).toEqual([
    { ...same, categoryId: "cat-lunch", origin: "receipt" },
  ]);
  expect(
    screen.getByText("レシートにまとめました。支出は1件です。"),
  ).toBeVisible();
  expect(screen.getByText("レシート · 買い物1件")).toBeVisible();
});
it("同額が2件なら選択するまで登録できず、別会計も選べる", async () => {
  const another = row("other", 1570, "shopping", draft.date);
  storage.saveBudgetData({ expenses: { "2024-02": [same, another] } });
  open();
  choose();
  await review();
  expect(confirm()).toBeDisabled();
  fireEvent.click(screen.getByLabelText("別の会計として登録"));
  fireEvent.click(confirm());
  expect(expenses()).toEqual([
    same,
    another,
    expect.objectContaining({ origin: "receipt", amount: 1570 }),
  ]);
});
it("登録したレシートをもう一度撮影し、選び忘れた購入だけを追加できる", async () => {
  open();
  choose();
  await review();
  fireEvent.click(confirm());
  const [old] = expenses();
  const extra = row("tea", 320, "shopping", draft.date);
  storage.saveBudgetData({ expenses: { "2024-02": [old, extra] } });
  choose();
  await review();
  expect(screen.getByRole("checkbox", { name: /レシート/ })).toBeChecked();
  fireEvent.click(screen.getByLabelText(/買い物リスト/));
  fireEvent.click(confirm());
  expect(expenses()).toEqual([{ ...old, purchaseLinks: extra.purchaseLinks }]);
});
it("確定直前の同額支出の入れ替わりを検知し、連打では登録せず、再確認して保存できる", async () => {
  storage.saveBudgetData({ expenses: { "2024-02": [same] } });
  open();
  choose();
  await review();
  const replacement = { ...same, id: "replacement" };
  storage.saveBudgetData({ expenses: { "2024-02": [replacement] } });
  fireEvent.click(confirm());
  fireEvent.click(confirm());
  expect(expenses()).toEqual([replacement]);
  expect(screen.getByRole("alert")).toHaveTextContent("支出が変わりました");
  expect(confirm()).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "最新の支出を確認" }));
  fireEvent.click(confirm());
  expect(expenses()).toEqual([
    { ...replacement, categoryId: "cat-lunch", origin: "receipt" },
  ]);
});
it("合算の書き込み失敗で元の支出と選択を維持し、再試行しても1件だけ保存する", async () => {
  storage.saveBudgetData({ expenses: { "2024-02": [same] } });
  open();
  choose();
  await review();
  jest.spyOn(storage, "saveBudgetData").mockReturnValueOnce(false);
  fireEvent.click(confirm());
  expect(expenses()).toEqual([same]);
  expect(saved).not.toHaveBeenCalled();
  fireEvent.click(confirm());
  expect(expenses()).toHaveLength(1);
  expect(expenses()[0].origin).toBe("receipt");
  expect(saved).toHaveBeenCalledTimes(1);
});

it.each(["改名", "削除", "復元"])(
  "既存会計のカテゴリが%sされたら再撮影時も未分類を含めて再確認する",
  async (change) => {
    const [lunch, book] = categories;
    const existing = {
      ...row("known", 1570, "receipt", draft.date),
      categoryId: book.id,
    };
    storage.saveBudgetData({ expenses: { "2024-02": [existing] } });
    if (change === "復元") saveBudgetCategories([lunch]);
    open();
    choose();
    await review();
    const select = screen.getByLabelText("カテゴリ（任意）");
    if (change === "削除") fireEvent.change(select, { target: { value: "" } });
    const latest =
      change === "削除" ? [lunch] : [lunch, { ...book, name: "読書" }];
    saveBudgetCategories(latest);
    fireEvent.click(confirm());
    expect(expenses()).toEqual([existing]);
    expect(confirm()).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("カテゴリ");
    expect(
      screen.getByRole("checkbox", {
        name: change === "削除" ? /未分類/ : /読書/,
      }),
    ).toBeChecked();
    fireEvent.change(select, { target: { value: "cat-lunch" } });
    fireEvent.click(confirm());
    expect(expenses()).toEqual([
      { ...existing, categoryId: "cat-lunch", purchaseLinks: [] },
    ]);
  },
);

it("カテゴリを選び直しても明示した別会計を維持し、同日同額の支出を2件残す", async () => {
  storage.saveBudgetData({ expenses: { "2024-02": [same] } });
  open();
  choose();
  await review();
  fireEvent.click(screen.getByLabelText("別の会計として登録"));
  saveBudgetCategories([{ ...categories[0], name: "外食" }, categories[1]]);
  fireEvent.click(confirm());
  expect(confirm()).toBeDisabled();
  expect(screen.getByLabelText("別の会計として登録")).toBeChecked();
  fireEvent.change(screen.getByLabelText("カテゴリ（任意）"), {
    target: { value: "cat-lunch" },
  });
  fireEvent.click(confirm());
  expect(expenses()).toEqual([
    same,
    expect.objectContaining({
      origin: "receipt",
      amount: 1570,
      categoryId: "cat-lunch",
    }),
  ]);
});

it("カテゴリと支出が同時に変わったときは選び直しだけで別の購入をまとめない", async () => {
  storage.saveBudgetData({ expenses: { "2024-02": [same] } });
  open();
  choose();
  await review();
  const replacement = row("replacement", 1570, "shopping", draft.date);
  storage.saveBudgetData({ expenses: { "2024-02": [replacement] } });
  saveBudgetCategories([{ ...categories[0], name: "外食" }, categories[1]]);
  fireEvent.click(confirm());
  fireEvent.change(screen.getByLabelText("カテゴリ（任意）"), {
    target: { value: "cat-lunch" },
  });
  fireEvent.click(confirm());
  expect(expenses()).toEqual([replacement]);
  expect(confirm()).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "最新の支出を確認" }));
  fireEvent.click(confirm());
  expect(expenses()).toEqual([
    { ...replacement, categoryId: "cat-lunch", origin: "receipt" },
  ]);
});
