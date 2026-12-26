import { act, renderHook } from "@testing-library/react";
import {
  getLocalChangeGeneration,
  getUserScopedKey,
  setCurrentUserId,
} from "@/lib/storage/core";
import texts from "../locales/ja.json";
import { regular } from "../__fixtures__/shopping";
import {
  commitShopping,
  readShoppingItems,
  saveShoppingItems,
} from "../storage";
import { STORAGE_KEY_SHOPPING } from "../storageKeys";
import { canRestoreShoppingItems } from "../validation";
import { useShopping } from "../useShopping";

const key = getUserScopedKey("shopping-items", "a");
const edited = { ...regular, name: "液体洗剤" };
const other = { ...regular, id: "b", name: "布巾", purchases: [], offers: [] };

beforeEach(() => {
  setCurrentUserId("a");
  localStorage.clear();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  setCurrentUserId(null);
  localStorage.clear();
});

it("時計が戻っても端末内の実績を読み書きできる。復元時だけ日本時間の購入日を確認する", () => {
  jest.useFakeTimers({ now: new Date("2024-12-31T15:00:00Z") });
  saveShoppingItems([regular]);
  expect(canRestoreShoppingItems([regular])).toBe(true);
  jest.setSystemTime(new Date("2024-12-31T14:59:59Z"));
  expect(canRestoreShoppingItems([regular])).toBe(false);
  expect(readShoppingItems()).toEqual([regular]);
  commitShopping("a", { add: [other] });
  expect(readShoppingItems()).toEqual([other, regular]);
});

it("スコープ別に書き、ログインが変わった場合は更新しない", () => {
  expect(STORAGE_KEY_SHOPPING).toBe("shopping-items");
  expect(readShoppingItems()).toEqual([]);
  commitShopping("a", { add: [regular] });
  expect(readShoppingItems()).toEqual([regular]);
  expect(getLocalChangeGeneration()).not.toBe("");
  setCurrentUserId("b");
  expect(readShoppingItems()).toEqual([]);
  expect(() => commitShopping("a", { add: [other] })).toThrow(
    texts.error.conflict,
  );
  setCurrentUserId(null);
  expect(() => commitShopping(null, { add: [other] })).toThrow(
    texts.error.conflict,
  );
  expect(localStorage.getItem(key)).toBe(JSON.stringify([regular]));
});
it("利用者が未確定のとき復元用の書き込みでも共通キーに買い物の情報を残さない", () => {
  setCurrentUserId(null);
  expect(() => saveShoppingItems([regular])).toThrow(texts.error.conflict);
  expect(localStorage.getItem(STORAGE_KEY_SHOPPING)).toBeNull();
});
it("別タブの他品目を保ち、削除済みや変更済みの品目を上書きしない", () => {
  saveShoppingItems([regular, other]);
  commitShopping("a", { original: regular, next: edited });
  const [fresh, b] = readShoppingItems();
  expect(fresh.name).toBe(edited.name);
  expect(fresh.updatedAt).toBeGreaterThan(1);
  expect(b).toEqual(other);
  expect(() => commitShopping("a", { original: regular, next: null })).toThrow(
    texts.error.conflict,
  );
  commitShopping("a", { original: fresh, next: null });
  expect(() => commitShopping("a", { original: fresh, next: regular })).toThrow(
    texts.error.conflict,
  );
  expect(readShoppingItems()).toEqual([other]);
});
it.each(["", "not json", "null", "[{}]"])(
  "壊れたデータ %s を上書きしない",
  (raw) => {
    localStorage.setItem(key, raw);
    expect(() => commitShopping("a", { add: [other] })).toThrow(
      texts.error.read,
    );
    expect(localStorage.getItem(key)).toBe(raw);
    const { result } = renderHook(useShopping);
    expect(result.current.items).toBeNull();
  },
);
it("読み取り不能を未登録と区別し、復帰時に再読込する", () => {
  saveShoppingItems([regular]);
  const spy = jest
    .spyOn(Storage.prototype, "getItem")
    .mockImplementation(() => {
      throw new Error("blocked");
    });
  expect(() => readShoppingItems()).toThrow(texts.error.read);
  const { result } = renderHook(useShopping);
  expect(result.current.items).toBeNull();
  spy.mockRestore();
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(result.current.items).toEqual([regular]);
});
it("書き込み失敗時も登録済みの情報は維持する", () => {
  saveShoppingItems([regular]);
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  expect(() => commitShopping("a", { add: [other] })).toThrow(
    texts.error.write,
  );
  expect(readShoppingItems()).toEqual([regular]);
});
it("更新時刻の保存だけが失敗したら本体の成功を反映する", () => {
  const write = Storage.prototype.setItem;
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    k,
    v,
  ) {
    if (k.endsWith("local-data-updated-at")) throw new Error("quota");
    write.call(this, k, v);
  });
  const { result } = renderHook(useShopping);
  act(() => commitShopping("a", { add: [regular] }));
  expect(result.current.items).toEqual([regular]);
});
it("同一タブと他タブの保存・日付変更を購読し、解除時にタイマーを破棄する", () => {
  jest.useFakeTimers({ now: new Date("2026-12-31T14:59:59Z") });
  const { result, unmount } = renderHook(useShopping);
  expect(result.current.today).toBe("2026-12-31");
  act(() => saveShoppingItems([regular]));
  expect(result.current.items).toEqual([regular]);
  localStorage.setItem(key, JSON.stringify([other]));
  act(() => {
    window.dispatchEvent(new Event("storage"));
  });
  expect(result.current.items).toEqual([other]);
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  expect(result.current.today).toBe("2027-01-01");
  jest.setSystemTime(new Date("2027-01-03T16:00:00Z"));
  act(() => {
    window.dispatchEvent(new Event("focus"));
  });
  expect(result.current.today).toBe("2027-01-04");
  unmount();
  expect(jest.getTimerCount()).toBe(0);
});
