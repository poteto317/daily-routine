import { getFunctions, httpsCallable } from "firebase/functions";
import { createExpenseCategories } from "../../__tests__/budgetFixtures";
import { scanReceipt } from "../scanReceipt";

jest.mock("firebase/functions", () => ({
  httpsCallable: jest.fn(),
  getFunctions: jest.fn(() => "region"),
}));
jest.mock("@/lib/firebase", () => ({
  getAuthInstance: () => ({ app: "app" }),
}));

const call = jest.fn();
const categories = createExpenseCategories();
const signal = new AbortController().signal;
const receipt = { date: "2024-02-29", amount: 2400, categoryIndex: 2 };
beforeEach(() => {
  jest.clearAllMocks();
  (httpsCallable as jest.Mock).mockReturnValue(call);
  call.mockResolvedValue({ data: receipt });
});

it("写真とカテゴリ名のみを送り、1始まりの番号を送信元のIDに戻す", async () => {
  const result = await scanReceipt("jpeg", categories, signal);
  expect(getFunctions).toHaveBeenCalledWith("app", "asia-northeast1");
  expect(httpsCallable).toHaveBeenCalledWith("region", "scanBudgetReceipt", {
    timeout: 70000,
    signal,
  });
  expect(call).toHaveBeenCalledWith({
    image: "jpeg",
    categories: ["ランチ", "書籍"],
  });
  expect(result).toEqual({
    date: "2024-02-29",
    amount: "2400",
    categoryId: "cat-book",
  });
});

it("最大100件・各100文字、空白のみの名称は送信しない。送信しなかった番号は選ばない", async () => {
  const many = Array.from({ length: 102 }, (_, i) => ({
    id: String(i),
    name: "あ".repeat(105),
    createdAt: "",
  }));
  call.mockResolvedValue({ data: { ...receipt, categoryIndex: 101 } });
  const result = await scanReceipt(
    "jpeg",
    [{ ...categories[0], name: "  " }, ...many],
    signal,
  );
  expect(call.mock.calls[0][0].categories).toEqual(
    Array(100).fill("あ".repeat(100)),
  );
  expect(result?.categoryId).toBe("");
});
