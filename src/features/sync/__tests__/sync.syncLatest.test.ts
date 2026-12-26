import {
  mockExistingSyncDocument,
  mockMissingSyncDocument,
  mockGetDoc,
  mockRunTransaction,
  mockSetDoc,
  setupSyncTestEnvironment,
} from "./sync.test.utils";
import { syncLatestData } from "../sync";
import { reloadAfterDownload } from "@/hooks/headerSyncReload";
import { setSyncStatusFromComparison } from "../sync/remoteStatus";
import { getSyncStatus, setSyncStatus } from "../sync/statusStore";
import * as todoListsStorage from "@/features/todo-lists/storage";
import * as routineStorage from "@/features/routine/storage";
import {
  createSyncPayloadFixture,
  createSyncDataFixture,
  routineFixture,
  todoCategoryFixture,
} from "./sync.test.fixtures";
import { seedSyncStorageReadMocks } from "./syncStorage.test.utils";

jest.mock("@/hooks/headerSyncReload", () => ({
  reloadAfterDownload: jest.fn(),
}));
jest.mock("../sync/remoteStatus", () => {
  const actual = jest.requireActual("../sync/remoteStatus");
  return {
    ...actual,
    setSyncStatusFromComparison: jest.fn(actual.setSyncStatusFromComparison),
  };
});

describe("sync latest", () => {
  beforeEach(() => {
    setupSyncTestEnvironment();
    seedSyncStorageReadMocks(createSyncPayloadFixture());
  });

  it("最新同期の失敗時は例外と同期状態に同じ文言を使う", async () => {
    mockGetDoc.mockRejectedValueOnce(
      new Error("Firebase Firestore unavailable"),
    );
    await expect(syncLatestData()).rejects.toMatchObject({
      code: "sync-latest-failed",
      message: "データベース unavailable",
    });
    expect(getSyncStatus()).toMatchObject({
      isSyncing: false,
      error: "データベース unavailable",
    });
    expect(mockSetDoc).not.toHaveBeenCalled();
  });

  it("syncLatestDataはクラウドが新しい場合にダウンロードを選択する", async () => {
    (routineStorage.getRoutines as jest.Mock).mockReturnValue([
      { id: "r1", title: "ローカル", updatedAt: "2026-02-12T00:00:00.000Z" },
    ]);

    const remoteData = createSyncDataFixture({
      routines: [{ ...routineFixture, id: "r2", title: "クラウド" }],
      todoCategories: [todoCategoryFixture],
      deviceId: "device-1",
      lastModified: Date.parse("2026-02-13T00:00:00.000Z"),
    });

    mockExistingSyncDocument(remoteData);
    const action = await syncLatestData();

    expect(action).toBe("downloaded");
    expect(setSyncStatusFromComparison).toHaveBeenCalledWith(
      remoteData.lastModified,
    );
    expect(mockGetDoc).toHaveBeenCalledTimes(2);
    expect(reloadAfterDownload).not.toHaveBeenCalled();
    expect(routineStorage.saveRoutines).toHaveBeenCalledWith(
      remoteData.routines,
    );
    expect(todoListsStorage.saveTodoCategories).toHaveBeenCalledWith([
      todoCategoryFixture,
    ]);
  });

  it("syncLatestDataはローカルが新しい場合にアップロードを選択する", async () => {
    (routineStorage.getRoutines as jest.Mock).mockReturnValue([
      { id: "r1", title: "ローカル", updatedAt: "2026-02-14T00:00:00.000Z" },
    ]);

    mockExistingSyncDocument(
      createSyncDataFixture({
        routines: [{ ...routineFixture, id: "r2", title: "クラウド" }],
        deviceId: "device-1",
        lastModified: Date.parse("2026-02-13T00:00:00.000Z"),
      }),
    );

    const action = await syncLatestData();

    expect(action).toBe("uploaded");
    expect(mockSetDoc).toHaveBeenCalled();
  });

  it("クラウドが空なら比較せずローカルの内容を1回だけ送信する", async () => {
    (routineStorage.getRoutines as jest.Mock).mockReturnValue([routineFixture]);
    mockMissingSyncDocument();
    await expect(syncLatestData()).resolves.toBe("uploaded");
    expect(setSyncStatusFromComparison).not.toHaveBeenCalled();
    expect(mockRunTransaction).toHaveBeenCalledTimes(1);
    // クラウド確認と、アップロード時の既存 dailyHistoryMonths 確認の 2 回
    expect(mockGetDoc).toHaveBeenCalledTimes(2);
  });

  it("syncLatestDataはデータがどちらにもない場合に no-data を返す", async () => {
    (routineStorage.getRoutines as jest.Mock).mockReturnValue([]);

    mockMissingSyncDocument();

    setSyncStatus({ lastSyncTime: 123 });
    const action = await syncLatestData();

    expect(action).toBe("no-data");
    expect(getSyncStatus().lastSyncTime).toBe(123);
    expect(setSyncStatusFromComparison).not.toHaveBeenCalled();
    expect(mockSetDoc).not.toHaveBeenCalled();
    expect(getSyncStatus()).toMatchObject({
      isSyncing: false,
      remoteLastModified: null,
      hasRemoteChanges: false,
      hasLocalChanges: false,
      error: null,
    });
  });

  it("syncLatestDataは更新時刻が同じ場合に up-to-date を返す", async () => {
    const sharedTimestamp = Date.parse("2026-02-13T00:00:00.000Z");

    (routineStorage.getRoutines as jest.Mock).mockReturnValue([
      { id: "r1", title: "ローカル", updatedAt: "2026-02-13T00:00:00.000Z" },
    ]);

    mockExistingSyncDocument(
      createSyncDataFixture({
        routines: [{ ...routineFixture, id: "r2", title: "クラウド" }],
        deviceId: "device-1",
        lastModified: sharedTimestamp,
      }),
    );

    const action = await syncLatestData();

    expect(action).toBe("up-to-date");
    expect(mockSetDoc).not.toHaveBeenCalled();
    expect(getSyncStatus()).toMatchObject({
      isSyncing: false,
      localLastModified: sharedTimestamp,
      remoteLastModified: sharedTimestamp,
      hasRemoteChanges: false,
      hasLocalChanges: false,
      error: null,
    });
  });
});
