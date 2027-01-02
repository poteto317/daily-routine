import {
  getStorageItem,
  setCurrentUserId,
  setStorageItem,
} from "@/lib/storage/core";
import { clearUndoOffer, deleteWithUndo, getUndoOffer } from "..";

const KEY = "undo-test";
type Item = { id: string; deleted?: boolean };
const read = () => getStorageItem<Item[]>(KEY, []);
const removeItem = (id: string) =>
  setStorageItem(
    KEY,
    read().filter((item) => item.id !== id),
  );

const deleteItem = (id: string, onRestored = jest.fn()) => {
  deleteWithUndo<Item[]>({
    key: KEY,
    message: `${id} を削除しました`,
    remove: () => removeItem(id),
    onRestored,
  });
  return onRestored;
};

beforeEach(() => {
  localStorage.clear();
  setCurrentUserId("user-1");
  clearUndoOffer();
  setStorageItem(KEY, [{ id: "a" }, { id: "b" }]);
});

afterEach(() => {
  jest.restoreAllMocks();
  setCurrentUserId(null);
});

const failWrites = () =>
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });

describe("deleteWithUndo", () => {
  it("削除して知らせ、後からの変更を残して元に戻す", () => {
    const onRestored = deleteItem("a");
    expect(read()).toEqual([{ id: "b" }]);
    expect(getUndoOffer()?.message).toBe("a を削除しました");

    setStorageItem(KEY, [...read(), { id: "c" }]);
    expect(getUndoOffer()?.undo()).toBe("restored");

    const restored = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(read()).toEqual(restored);
    expect(onRestored).toHaveBeenCalledWith(restored);
  });

  it("保存に失敗して消えなかったときは知らせない", () => {
    failWrites();
    deleteItem("a");
    expect(read()).toHaveLength(2);
    expect(getUndoOffer()).toBeNull();
  });

  it("元に戻す保存に失敗したら、もう一度押せる", () => {
    const onRestored = deleteItem("a");
    const spy = failWrites();
    expect(getUndoOffer()?.undo()).toBe("failed");
    expect(onRestored).not.toHaveBeenCalled();

    spy.mockRestore();
    expect(getUndoOffer()?.undo()).toBe("restored");
    expect(read()).toHaveLength(2);
  });

  it.each([null, "{壊れた値"])(
    "今の保存データが読めない（%p）ときは書き込まない",
    (raw) => {
      deleteItem("a");
      jest.spyOn(Storage.prototype, "getItem").mockReturnValue(raw);
      const write = jest.spyOn(Storage.prototype, "setItem");
      expect(getUndoOffer()?.undo()).toBe("failed");
      expect(write).not.toHaveBeenCalled();
    },
  );

  it("利用者が替わったら何もしない", () => {
    const onRestored = deleteItem("a");
    setCurrentUserId("user-2");
    setStorageItem(KEY, [{ id: "other" }]);
    expect(getUndoOffer()?.undo()).toBe("expired");
    expect(read()).toEqual([{ id: "other" }]);
    expect(onRestored).not.toHaveBeenCalled();
  });

  it("別の操作でもう戻っていれば、書き込まずに成功とする", () => {
    const onRestored = deleteItem("a");
    setStorageItem(KEY, [{ id: "a" }, { id: "b" }]);
    expect(getUndoOffer()?.undo()).toBe("restored");
    expect(onRestored).not.toHaveBeenCalled();
  });

  it("後から入れ直されていれば、そちらを残したことを伝える", () => {
    setStorageItem(KEY, { day: { id: "old" } });
    deleteWithUndo({
      key: KEY,
      message: "",
      remove: () => setStorageItem(KEY, {}),
      onRestored: jest.fn(),
    });
    setStorageItem(KEY, { day: { id: "new" } });
    expect(getUndoOffer()?.undo()).toBe("superseded");
    expect(getStorageItem(KEY, {})).toEqual({ day: { id: "new" } });
  });

  it("一度も保存していない状態からの削除も戻せる", () => {
    localStorage.clear();
    deleteWithUndo({
      key: KEY,
      message: "",
      remove: () => setStorageItem(KEY, [{ id: "a", deleted: true }]),
      onRestored: jest.fn(),
    });
    expect(getUndoOffer()?.undo()).toBe("restored");
    expect(read()).toEqual([]);
  });
});
