jest.mock("@/hooks/headerSyncReload", () => ({
  reloadAfterDownload: jest.fn(),
}));

import {
  mockExistingSyncDocument,
  mockSetDoc,
  setupSyncTestEnvironment,
} from "./sync.test.utils";
import {
  DIRTY_CHANGE_GENERATION,
  getCurrentUserId,
  getLocalChangeGeneration,
  getLocalDataUpdatedAt,
  getSyncedChangeGeneration,
  markLocalDataChanged,
  saveSyncedChangeGeneration,
  setCurrentUserId,
  setStorageItem,
} from "@/lib/storage/core";
import { reloadAfterDownload } from "@/hooks/headerSyncReload";
import * as todoListsStorage from "@/features/todo-lists/storage";
import { downloadFromFirestore, uploadToFirestore } from "../sync";
import { collectLocalSyncData } from "../sync/localData";
import {
  refreshSyncStatusFromStoredRemote,
  setSyncStatusFromComparison,
} from "../sync/remoteStatus";
import { getSyncStatus, setSyncStatus } from "../sync/statusStore";
import * as syncedContentHash from "../sync/syncedContentHash";
import { createSyncDataFixture } from "./sync.test.fixtures";

const T_REMOTE = 1_000_000;

describe("変更の世代による同期判定", () => {
  let now = 2_000_000;
  const mockGetTodoLists = todoListsStorage.getTodoLists as jest.Mock;

  const tick = () => {
    now += 1000;
  };

  /** 保存の経路で判定し直した結果 */
  const refreshedHasLocalChanges = () => {
    refreshSyncStatusFromStoredRemote();
    return getSyncStatus().hasLocalChanges;
  };

  const saveTodo = (id: string) => {
    tick();
    setStorageItem("todo-lists", [{ id }]);
  };

  const userKey = (uid: string) =>
    localStorage.getItem(`user:${uid}:synced-change-generation`);

  beforeEach(() => {
    setupSyncTestEnvironment();
    setCurrentUserId("user-1");
    jest.spyOn(Date, "now").mockImplementation(() => now);
    setSyncStatus({ remoteLastModified: T_REMOTE });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("保存の経路", () => {
    it("ハッシュを計算しない", () => {
      syncedContentHash.saveSyncedContentHash(collectLocalSyncData());
      saveTodo("1");
      const compute = jest.spyOn(syncedContentHash, "computeContentHash");

      expect(refreshedHasLocalChanges()).toBe(true);

      expect(compute).not.toHaveBeenCalled();
    });

    it("変更後は true、アップロード後は false、同じ値の書き直しでは false のまま", async () => {
      saveTodo("1");
      expect(refreshedHasLocalChanges()).toBe(true);

      tick();
      await uploadToFirestore();
      expect(refreshedHasLocalChanges()).toBe(false);

      saveTodo("1");
      expect(refreshedHasLocalChanges()).toBe(false);
    });

    it("ダウンロード後は false", async () => {
      saveTodo("1");
      saveSyncedChangeGeneration(DIRTY_CHANGE_GENERATION);
      mockExistingSyncDocument(
        createSyncDataFixture({ lastModified: T_REMOTE, deviceId: "other" }),
      );

      await downloadFromFirestore({ reload: false });
      expect(getSyncedChangeGeneration()).toBe(getLocalChangeGeneration());

      saveTodo("1");
      expect(refreshedHasLocalChanges()).toBe(false);
    });
  });

  describe("アップロード", () => {
    it("送信中の変更は true で残り、更新時刻を書き戻さない", async () => {
      saveTodo("1");
      mockSetDoc.mockImplementationOnce(async () => {
        saveTodo("2");
      });

      await uploadToFirestore();

      const editedAt = now;
      expect(getLocalDataUpdatedAt()).toBe(editedAt);
      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        hasLocalChanges: true,
        localLastModified: editedAt,
      });
      expect(refreshedHasLocalChanges()).toBe(true);
    });

    it.each([
      ["送信開始と同じ時刻", 0],
      ["送信開始より前の時刻（時計の巻き戻り）", -500],
    ])("送信中の変更が%sでも、判定し直して true のまま", async (_, offset) => {
      saveTodo("1");
      mockSetDoc.mockImplementationOnce(async () => {
        now += offset;
        setStorageItem("todo-lists", [{ id: "2" }]);
        mockGetTodoLists.mockReturnValue([{ id: "2" }]);
      });

      await uploadToFirestore();

      expect(refreshedHasLocalChanges()).toBe(true);
      setSyncStatusFromComparison(getSyncStatus().remoteLastModified ?? 0);
      expect(getSyncStatus().hasLocalChanges).toBe(true);
    });

    it("データを集めている間に世代が変わった場合は同期済みにしない", async () => {
      saveTodo("1");
      mockGetTodoLists.mockImplementationOnce(() => {
        markLocalDataChanged();
        return [];
      });

      await uploadToFirestore();

      expect(getSyncedChangeGeneration()).not.toBe(getLocalChangeGeneration());
      expect(getSyncStatus().hasLocalChanges).toBe(true);
    });

    it("送信中にユーザーが切り替わったら、切り替わり先の記録と状態を書き換えない", async () => {
      saveTodo("1");
      const editedAt = now;
      mockSetDoc.mockImplementationOnce(async () => {
        setCurrentUserId("user-2");
        tick();
      });

      await uploadToFirestore();

      expect(userKey("user-1")).toBeNull();
      expect(userKey("user-2")).toBeNull();
      expect(
        localStorage.getItem("user:user-2:synced-content-hash"),
      ).toBeNull();
      expect(
        localStorage.getItem("user:user-2:local-data-updated-at"),
      ).toBeNull();
      expect(localStorage.getItem("user:user-1:local-data-updated-at")).toBe(
        String(editedAt),
      );
      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        remoteLastModified: T_REMOTE,
      });
    });
  });

  describe("ダウンロード", () => {
    it("ダウンロード中にユーザーが切り替わったら世代を保存しない", async () => {
      mockExistingSyncDocument(
        createSyncDataFixture({ lastModified: T_REMOTE, deviceId: "other" }),
      );
      (todoListsStorage.saveTodoLists as jest.Mock).mockImplementationOnce(() =>
        setCurrentUserId("user-2"),
      );

      await downloadFromFirestore();

      expect(reloadAfterDownload).not.toHaveBeenCalled();
      expect(getSyncStatus().isSyncing).toBe(false);
      expect(getCurrentUserId()).toBe("user-2");
      expect(
        localStorage.getItem("user:user-2:synced-content-hash"),
      ).toBeNull();
      expect(
        localStorage.getItem("user:user-2:local-data-updated-at"),
      ).toBeNull();
      expect(userKey("user-1")).toBeNull();
      expect(userKey("user-2")).toBeNull();
    });
  });

  describe("監視・最新同期の経路", () => {
    beforeEach(() => {
      mockGetTodoLists.mockReturnValue([]);
      syncedContentHash.saveSyncedContentHash(collectLocalSyncData());
      saveTodo("1");
    });

    it("ハッシュが一致したら、以後の保存の経路も false", () => {
      setSyncStatusFromComparison(T_REMOTE);

      expect(getSyncStatus().hasLocalChanges).toBe(false);
      expect(getSyncedChangeGeneration()).toBe(getLocalChangeGeneration());
      expect(refreshedHasLocalChanges()).toBe(false);
    });

    it("ハッシュが不一致なら dirty を保存し、保存の経路も true", () => {
      mockGetTodoLists.mockReturnValue([{ id: "changed" }]);

      setSyncStatusFromComparison(T_REMOTE);

      expect(getSyncStatus().hasLocalChanges).toBe(true);
      expect(getSyncedChangeGeneration()).toBe(DIRTY_CHANGE_GENERATION);
      expect(refreshedHasLocalChanges()).toBe(true);
    });

    it("ハッシュが未保存なら dirty を保存する", () => {
      localStorage.removeItem("user:user-1:synced-content-hash");

      setSyncStatusFromComparison(T_REMOTE);

      expect(getSyncedChangeGeneration()).toBe(DIRTY_CHANGE_GENERATION);
    });

    it("データを集めている間に世代が変わった場合は同期済みにしない", () => {
      mockGetTodoLists.mockImplementationOnce(() => {
        markLocalDataChanged();
        return [];
      });

      setSyncStatusFromComparison(T_REMOTE);

      expect(getSyncedChangeGeneration()).not.toBe(getLocalChangeGeneration());
      expect(refreshedHasLocalChanges()).toBe(true);
    });

    it("更新時刻が新しくない場合は、保存済みの同期済み世代を上書きしない", () => {
      saveSyncedChangeGeneration(DIRTY_CHANGE_GENERATION);

      setSyncStatusFromComparison(now);

      expect(getSyncedChangeGeneration()).toBe(DIRTY_CHANGE_GENERATION);
    });

    it("更新時刻が新しくなく同期済みが未保存なら、現在の世代を保存する", () => {
      setSyncStatusFromComparison(now);

      expect(getSyncedChangeGeneration()).toBe(getLocalChangeGeneration());
    });

    it("リモートが新しく同期済みが未保存なら、世代を保存しない", () => {
      setSyncStatusFromComparison(now + 1000);

      expect(getSyncedChangeGeneration()).toBeNull();
    });

    it("ユーザー未確定なら世代を保存しない", () => {
      setCurrentUserId(null);
      tick();
      setStorageItem("todo-lists", [{ id: "1" }]);

      setSyncStatusFromComparison(T_REMOTE);
      setSyncStatusFromComparison(now);

      expect(localStorage.getItem("synced-change-generation")).toBeNull();
    });
  });
});
