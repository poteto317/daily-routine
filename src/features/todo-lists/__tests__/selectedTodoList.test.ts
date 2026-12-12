import {
  getLocalDataUpdatedAt,
  getUserScopedKey,
  LOCAL_DATA_UPDATED_AT_EVENT,
  setCurrentUserId,
  STORAGE_WRITE_FAILED_EVENT,
} from "@/lib/storage/core";
import { STORAGE_KEY_SELECTED_TODO_LIST_ID } from "../storageKeys";

describe("selectedTodoList", () => {
  beforeEach(() => {
    jest.resetModules();
    localStorage.clear();
    setCurrentUserId(null);
  });

  it("保存済みの選択リストIDを復元する", async () => {
    await jest.isolateModulesAsync(async () => {
      const { saveSelectedTodoListId } = await import("../storage");
      saveSelectedTodoListId("list-1");

      const { getSelectedTodoListId } = await import("../selectedTodoList");

      expect(getSelectedTodoListId()).toBe("list-1");
    });
  });

  it("選択リストIDの更新を永続化して購読者へ通知する", async () => {
    await jest.isolateModulesAsync(async () => {
      const listener = jest.fn();
      const { getStoredSelectedTodoListId } = await import("../storage");
      const {
        getSelectedTodoListId,
        setSelectedTodoListId,
        subscribeSelectedTodoListId,
      } = await import("../selectedTodoList");

      const unsubscribe = subscribeSelectedTodoListId(listener);
      setSelectedTodoListId("list-2");

      expect(getSelectedTodoListId()).toBe("list-2");
      expect(getStoredSelectedTodoListId()).toBe("list-2");
      expect(listener).toHaveBeenCalledTimes(1);

      unsubscribe();
      setSelectedTodoListId(null);

      expect(getStoredSelectedTodoListId()).toBeNull();
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  it("選択解除時は未スコープの selected-todo-list-id も消す", async () => {
    await jest.isolateModulesAsync(async () => {
      const storageCore = await import("@/lib/storage/core");
      storageCore.setCurrentUserId("uid-1");
      localStorage.setItem("selected-todo-list-id", "stale");
      localStorage.setItem(
        storageCore.getUserScopedKey(STORAGE_KEY_SELECTED_TODO_LIST_ID),
        JSON.stringify("scoped"),
      );
      const { saveSelectedTodoListId } = await import("../storage");

      saveSelectedTodoListId(null);

      expect(localStorage.getItem("selected-todo-list-id")).toBeNull();
      expect(
        localStorage.getItem("user:uid-1:selected-todo-list-id"),
      ).toBeNull();
    });
  });

  it("保存成功でも同期対象外のため localDataUpdatedAt は進まない", async () => {
    await jest.isolateModulesAsync(async () => {
      const before = getLocalDataUpdatedAt();
      const { saveSelectedTodoListId, getStoredSelectedTodoListId } =
        await import("../storage");
      saveSelectedTodoListId("list-ts");
      expect(getStoredSelectedTodoListId()).toBe("list-ts");
      expect(getLocalDataUpdatedAt()).toBe(before);
    });
  });

  it("setItem 失敗でも例外は外へ出ず、失敗イベントが飛び時刻は進まない", async () => {
    await jest.isolateModulesAsync(async () => {
      const before = getLocalDataUpdatedAt();
      const failed = jest.fn();
      window.addEventListener(STORAGE_WRITE_FAILED_EVENT, failed);
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = jest.fn(() => {
        throw new Error("quota");
      });

      try {
        const { saveSelectedTodoListId } = await import("../storage");
        expect(() => saveSelectedTodoListId("list-fail")).not.toThrow();
        expect(failed).toHaveBeenCalled();
        expect(getLocalDataUpdatedAt()).toBe(before);
      } finally {
        Storage.prototype.setItem = original;
        window.removeEventListener(STORAGE_WRITE_FAILED_EVENT, failed);
      }
    });
  });

  it("旧 raw 文字列は同期で読め、遅延書戻しでJSON化し更新時刻は進めない", async () => {
    await jest.isolateModulesAsync(async () => {
      const storageCore = await import("@/lib/storage/core");
      storageCore.setCurrentUserId("uid-raw");
      const scoped = storageCore.getUserScopedKey(
        STORAGE_KEY_SELECTED_TODO_LIST_ID,
      );
      localStorage.setItem(scoped, "list-raw");

      const updated = jest.fn();
      window.addEventListener(storageCore.LOCAL_DATA_UPDATED_AT_EVENT, updated);
      const before = storageCore.getLocalDataUpdatedAt();

      const { getStoredSelectedTodoListId } = await import("../storage");
      expect(getStoredSelectedTodoListId()).toBe("list-raw");
      expect(updated).not.toHaveBeenCalled();
      expect(storageCore.getLocalDataUpdatedAt()).toBe(before);

      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(updated).not.toHaveBeenCalled();
      expect(storageCore.getLocalDataUpdatedAt()).toBe(before);
      expect(JSON.parse(localStorage.getItem(scoped) ?? "null")).toBe(
        "list-raw",
      );

      window.removeEventListener(
        storageCore.LOCAL_DATA_UPDATED_AT_EVENT,
        updated,
      );
    });
  });

  it("null 削除はスコープと未スコープの両方を消す", async () => {
    await jest.isolateModulesAsync(async () => {
      const storageCore = await import("@/lib/storage/core");
      storageCore.setCurrentUserId("uid-both");
      const scoped = storageCore.getUserScopedKey(
        STORAGE_KEY_SELECTED_TODO_LIST_ID,
      );
      localStorage.setItem(scoped, JSON.stringify("keep"));
      localStorage.setItem(STORAGE_KEY_SELECTED_TODO_LIST_ID, "stale");

      const before = storageCore.getLocalDataUpdatedAt();
      const { saveSelectedTodoListId } = await import("../storage");
      saveSelectedTodoListId(null);

      expect(localStorage.getItem(scoped)).toBeNull();
      expect(
        localStorage.getItem(STORAGE_KEY_SELECTED_TODO_LIST_ID),
      ).toBeNull();
      expect(storageCore.getLocalDataUpdatedAt()).toBe(before);
    });
  });

  it("遅延書戻し前に別IDを保存したら旧rawで上書きしない", async () => {
    await jest.isolateModulesAsync(async () => {
      const storageCore = await import("@/lib/storage/core");
      storageCore.setCurrentUserId("uid-race");
      const scoped = storageCore.getUserScopedKey(
        STORAGE_KEY_SELECTED_TODO_LIST_ID,
      );
      localStorage.setItem(scoped, "list-old");
      const before = storageCore.getLocalDataUpdatedAt();

      const { getStoredSelectedTodoListId, saveSelectedTodoListId } =
        await import("../storage");
      expect(getStoredSelectedTodoListId()).toBe("list-old");
      saveSelectedTodoListId("list-new");

      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(JSON.parse(localStorage.getItem(scoped) ?? "null")).toBe(
        "list-new",
      );
      expect(storageCore.getLocalDataUpdatedAt()).toBe(before);
    });
  });

  it("書戻し失敗でも同期戻りはrawのまま、復帰後の再読込でJSON化する", async () => {
    await jest.isolateModulesAsync(async () => {
      const storageCore = await import("@/lib/storage/core");
      storageCore.setCurrentUserId("uid-retry");
      const scoped = storageCore.getUserScopedKey(
        STORAGE_KEY_SELECTED_TODO_LIST_ID,
      );
      localStorage.setItem(scoped, "list-retry");

      const original = Storage.prototype.setItem;
      let failOnce = true;
      Storage.prototype.setItem = jest.fn(function (
        this: Storage,
        key: string,
        value: string,
      ) {
        if (failOnce && key === scoped) {
          failOnce = false;
          throw new Error("quota");
        }
        return original.call(this, key, value);
      });

      try {
        const { getStoredSelectedTodoListId } = await import("../storage");
        expect(getStoredSelectedTodoListId()).toBe("list-retry");
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(localStorage.getItem(scoped)).toBe("list-retry");

        expect(getStoredSelectedTodoListId()).toBe("list-retry");
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(JSON.parse(localStorage.getItem(scoped) ?? "null")).toBe(
          "list-retry",
        );
      } finally {
        Storage.prototype.setItem = original;
      }
    });
  });

  it("JSON保存済みの読込では遅延書戻しを走らせない", async () => {
    await jest.isolateModulesAsync(async () => {
      const storageCore = await import("@/lib/storage/core");
      storageCore.setCurrentUserId("uid-json");
      const { saveSelectedTodoListId, getStoredSelectedTodoListId } =
        await import("../storage");
      saveSelectedTodoListId("list-json");
      const before = storageCore.getLocalDataUpdatedAt();
      const updated = jest.fn();
      window.addEventListener(storageCore.LOCAL_DATA_UPDATED_AT_EVENT, updated);

      const setItemSpy = jest.spyOn(Storage.prototype, "setItem");
      const callsBefore = setItemSpy.mock.calls.length;
      expect(getStoredSelectedTodoListId()).toBe("list-json");
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(updated).not.toHaveBeenCalled();
      expect(storageCore.getLocalDataUpdatedAt()).toBe(before);
      expect(setItemSpy.mock.calls.length).toBe(callsBefore);
      setItemSpy.mockRestore();
      window.removeEventListener(
        storageCore.LOCAL_DATA_UPDATED_AT_EVENT,
        updated,
      );
    });
  });
});
