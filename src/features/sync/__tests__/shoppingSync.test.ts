import { getBudgetData, saveBudgetData } from "@/features/budget/storageData";
import { row } from "@/features/budget/checkout/__fixtures__/expenses";
import { regular } from "@/features/shopping/__fixtures__/shopping";
import {
  saveShoppingItems,
  readShoppingItems,
} from "@/features/shopping/storage";
import { getUserScopedKey, setCurrentUserId } from "@/lib/storage/core";
import {
  collectRegisteredSyncData,
  hasRegisteredLocalSyncData,
  saveRegisteredSyncData,
} from "../sync/featureRegistry";
import {
  watchRemoteChanges,
  resetWatchRemoteForTests,
} from "../sync/watchRemote";
import { subscribeUserDoc } from "../sync/userDocWatch";
import { getSyncStatus } from "../sync/statusStore";

jest.mock("../sync/userDocWatch", () => ({
  subscribeUserDoc: jest.fn(() => jest.fn()),
}));
jest.mock("../sync/deviceId", () => ({ getDeviceId: () => "own" }));
jest.mock("../sync/remoteChangeNotification", () => ({
  notifyRemoteChange: jest.fn(),
}));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2024-12-31T15:00:00Z") });
  localStorage.clear();
  setCurrentUserId("shop");
});
afterEach(() => {
  jest.useRealTimers();
  resetWatchRemoteForTests();
  setCurrentUserId(null);
  localStorage.clear();
});

it("買い物だけでもデータありと判定し、候補と今日の実績、未来の予定を復元する", () => {
  saveShoppingItems([regular]);
  const data = collectRegisteredSyncData();
  expect(data.shoppingItems).toEqual([regular]);
  expect(hasRegisteredLocalSyncData(data)).toBe(true);
  saveRegisteredSyncData({ shoppingItems: [] });
  expect(readShoppingItems()).toEqual([]);
  saveRegisteredSyncData({ shoppingItems: data.shoppingItems });
  saveRegisteredSyncData({ todoLists: [] });
  expect(readShoppingItems()).toEqual([regular]);
});
it.each(
  [
    null,
    {},
    [
      {
        ...regular,
        purchases: [{ ...regular.purchases[0], date: "2025-01-02" }],
      },
    ],
    [regular, regular],
    [{ ...regular, purchases: [{}] }],
  ].map((value) => ({ value })),
)("壊れた買い物データがあるなら他の項目も保存前に止める %#", ({ value }) => {
  const key = getUserScopedKey("daily-routines");
  localStorage.setItem(key, "[1]");
  expect(() =>
    saveRegisteredSyncData({
      routines: [],
      shoppingItems: value as (typeof regular)[],
    }),
  ).toThrow();
  expect(localStorage.getItem(key)).toBe("[1]");
});
it("利用者が未確定なら購入実績を含むデータを他の項目の保存前に拒否する", () => {
  setCurrentUserId(null);
  localStorage.setItem("daily-routines", "[1]");
  expect(() =>
    saveRegisteredSyncData({ routines: [], shoppingItems: [regular] }),
  ).toThrow();
  expect(localStorage.getItem("daily-routines")).toBe("[1]");
  expect(localStorage.getItem("shopping-items")).toBeNull();
  saveRegisteredSyncData({ shoppingItems: [] });
  expect(localStorage.getItem("shopping-items")).toBeNull();
});
it("旧データから復元する時も端末内で読み取れないデータがあれば保存前に止める", () => {
  const key = getUserScopedKey("daily-routines");
  localStorage.setItem(key, "[1]");
  localStorage.setItem(getUserScopedKey("shopping-items"), "broken");
  expect(() => saveRegisteredSyncData({ routines: [] })).toThrow();
  expect(localStorage.getItem(key)).toBe("[1]");
  expect(() => collectRegisteredSyncData()).toThrow();
});
it("端末で読み取れなくてもリモート監視は後続の購読者にも通知を続ける", () => {
  localStorage.setItem(getUserScopedKey("shopping-items"), "broken");
  const first = jest.fn();
  const second = jest.fn();
  watchRemoteChanges(first);
  watchRemoteChanges(second);
  const { onData } = jest.mocked(subscribeUserDoc).mock.calls[0][0];
  onData({
    exists: () => true,
    data: () => ({ lastModified: 1, deviceId: "other" }),
  } as unknown as Parameters<typeof onData>[0]);
  expect(first).toHaveBeenCalledWith(true);
  expect(second).toHaveBeenCalledWith(true);
  expect(getSyncStatus()).toMatchObject({
    hasLocalChanges: true,
    error: expect.any(String),
  });
});

it("同期後もレシートの合計と購入の関連を維持し、別の支出を作らない", () => {
  const purchase = { ...regular.purchases[0], budget: "posted" as const };
  const item = { ...regular, purchases: [purchase] };
  const expense = {
    ...row("linked", 500, "receipt"),
    date: purchase.date,
    purchaseLinks: [
      {
        purchaseId: purchase.id,
        date: purchase.date,
        amount: purchase.amount!,
      },
    ],
  };
  const original = { expenses: { "2025-01": [expense] } };
  saveBudgetData(original);
  saveShoppingItems([item]);
  const data = collectRegisteredSyncData();
  saveRegisteredSyncData({ shoppingItems: [], budgetData: { expenses: {} } });
  saveRegisteredSyncData(data);
  expect(readShoppingItems()).toEqual([item]);
  expect(getBudgetData()).toEqual(original);
});
