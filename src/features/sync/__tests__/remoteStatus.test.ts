import { setupSyncTestEnvironment } from "./sync.test.utils";
import {
  setSyncStatusFromComparison,
  refreshSyncStatusFromStoredRemote,
} from "../sync/remoteStatus";
import { getSyncStatus, setSyncStatus } from "../sync/statusStore";
import { saveSyncedContentHash } from "../sync/syncedContentHash";
import { setCurrentUserId } from "@/lib/storage/core";
import * as localData from "../sync/localData";

jest.mock("../sync/localData", () => ({
  collectLocalSyncData: jest.fn(),
  getLocalLastModified: jest.fn(),
  saveSyncDataToLocal: jest.fn(),
  hasLocalData: jest.fn(),
}));

const mockCollectLocalSyncData = localData.collectLocalSyncData as jest.Mock;
const mockGetLocalLastModified = localData.getLocalLastModified as jest.Mock;

const T_REMOTE = 1_000_000;
const T_LOCAL_NEWER = 1_000_001;

describe("remoteStatus / setSyncStatusFromComparison", () => {
  beforeEach(() => {
    setupSyncTestEnvironment();
    setCurrentUserId(null);
    jest.clearAllMocks();
    mockCollectLocalSyncData.mockReset();
    mockGetLocalLastModified.mockReset();
    localStorage.clear();
  });

  it("比較中に読み取れないデータがあれば未同期を維持し、内容を出さずにエラーを表示する", () => {
    setCurrentUserId("user-1");
    mockGetLocalLastModified.mockReturnValue(T_LOCAL_NEWER);
    saveSyncedContentHash({ routines: [] });
    mockCollectLocalSyncData.mockImplementationOnce(() => {
      throw new Error("private");
    });
    setSyncStatusFromComparison(T_REMOTE);
    const status = getSyncStatus();
    expect(status.hasLocalChanges).toBe(true);
    expect(status.error).toBeTruthy();
    expect(status.error).not.toContain("private");
  });
  it("端末側の再判定で読み取れないデータも未同期として通知する", () => {
    mockGetLocalLastModified.mockImplementationOnce(() => {
      throw new Error("private");
    });
    refreshSyncStatusFromStoredRemote();
    expect(getSyncStatus()).toMatchObject({
      hasLocalChanges: true,
      error: expect.any(String),
    });
  });

  it("端末が読めない間のクラウド時刻を保持して端末側の再判定に使う", () => {
    mockGetLocalLastModified
      .mockImplementationOnce(() => {
        throw new Error("invalid");
      })
      .mockReturnValue(100);
    mockCollectLocalSyncData.mockReturnValue({ routines: [] });
    setSyncStatusFromComparison(200);
    expect(getSyncStatus()).toMatchObject({
      remoteLastModified: 200,
      hasLocalChanges: true,
      error: expect.any(String),
    });
    refreshSyncStatusFromStoredRemote();
    expect(getSyncStatus()).toMatchObject({
      remoteLastModified: 200,
      localLastModified: 100,
      hasRemoteChanges: true,
      hasLocalChanges: false,
      error: null,
    });
  });

  it("再比較で全データを読めたら読み取りエラーだけ解除する", () => {
    setCurrentUserId("user-1");
    const saved = { routines: [] };
    mockGetLocalLastModified.mockReturnValue(T_LOCAL_NEWER);
    saveSyncedContentHash(saved);
    mockCollectLocalSyncData
      .mockImplementationOnce(() => {
        throw new Error("unreadable");
      })
      .mockReturnValue(saved);
    setSyncStatusFromComparison(T_REMOTE);
    expect(getSyncStatus().error).toBeTruthy();
    setSyncStatusFromComparison(T_REMOTE);
    expect(getSyncStatus()).toMatchObject({
      error: null,
      hasLocalChanges: false,
    });
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(2);
    setSyncStatus({ error: "network" });
    setSyncStatusFromComparison(T_REMOTE);
    expect(getSyncStatus().error).toBe("network");
  });

  it("時刻だけ読めてもエラーを消さず、端末データの再読込に成功してから解除する", () => {
    mockGetLocalLastModified
      .mockImplementationOnce(() => {
        throw new Error("invalid");
      })
      .mockReturnValue(T_LOCAL_NEWER);
    mockCollectLocalSyncData
      .mockImplementationOnce(() => {
        throw new Error("still invalid");
      })
      .mockReturnValue({ routines: [] });
    refreshSyncStatusFromStoredRemote();
    const error = getSyncStatus().error;
    expect(error).toBeTruthy();
    refreshSyncStatusFromStoredRemote();
    expect(getSyncStatus()).toMatchObject({ error, hasLocalChanges: true });
    refreshSyncStatusFromStoredRemote();
    expect(getSyncStatus().error).toBeNull();
    refreshSyncStatusFromStoredRemote();
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(2);
  });

  it("localLastModified > remoteLastModified のとき hasLocalChanges = true", () => {
    mockGetLocalLastModified.mockReturnValue(T_LOCAL_NEWER);
    mockCollectLocalSyncData.mockReturnValue({ routines: [] });

    setSyncStatusFromComparison(T_REMOTE);

    expect(getSyncStatus().hasLocalChanges).toBe(true);
  });

  it("localLastModified <= remoteLastModified のとき hasLocalChanges = false", () => {
    mockGetLocalLastModified.mockReturnValue(T_REMOTE);
    mockCollectLocalSyncData.mockReturnValue({ routines: [] });

    setSyncStatusFromComparison(T_REMOTE);

    expect(getSyncStatus().hasLocalChanges).toBe(false);
  });

  it("ハッシュ未保存の場合はタイムスタンプ比較のみ（hasLocalChanges = true）", () => {
    mockGetLocalLastModified.mockReturnValue(T_LOCAL_NEWER);
    mockCollectLocalSyncData.mockReturnValue({ routines: [] });
    // ハッシュを保存しない

    setSyncStatusFromComparison(T_REMOTE);

    expect(getSyncStatus().hasLocalChanges).toBe(true);
  });

  it("タイムスタンプが新しくても、ハッシュが一致すれば hasLocalChanges = false", () => {
    setCurrentUserId("user-1");
    const syncedData = { routines: [], settings: { theme: "auto" } };
    mockGetLocalLastModified.mockReturnValue(T_LOCAL_NEWER);
    mockCollectLocalSyncData.mockReturnValue(syncedData);

    // 設定を変更後に元に戻した状態: ハッシュは同期済みデータと同一
    saveSyncedContentHash(syncedData);

    setSyncStatusFromComparison(T_REMOTE);

    expect(getSyncStatus().hasLocalChanges).toBe(false);
  });

  it("タイムスタンプが新しく、ハッシュが不一致なら hasLocalChanges = true のまま", () => {
    setCurrentUserId("user-1");
    const syncedData = { routines: [] };
    const localData2 = { routines: [{ id: "r1" }] }; // 実際に変更あり
    mockGetLocalLastModified.mockReturnValue(T_LOCAL_NEWER);
    mockCollectLocalSyncData.mockReturnValue(localData2);

    // 同期済みハッシュは syncedData を元に計算
    saveSyncedContentHash(syncedData);

    setSyncStatusFromComparison(T_REMOTE);

    expect(getSyncStatus().hasLocalChanges).toBe(true);
  });

  it("currentUserId が null のとき、ハッシュ比較をスキップして hasLocalChanges = true のまま", () => {
    // currentUserId は beforeEach で null にリセット済み
    mockGetLocalLastModified.mockReturnValue(T_LOCAL_NEWER);
    mockCollectLocalSyncData.mockReturnValue({ routines: [] });

    setSyncStatusFromComparison(T_REMOTE);

    // スコープ未確立時はハッシュ比較をスキップし、タイムスタンプ判定のみ
    expect(getSyncStatus().hasLocalChanges).toBe(true);
  });

  it("hasRemoteChanges: remoteLastModified > localLastModified のとき true", () => {
    mockGetLocalLastModified.mockReturnValue(T_REMOTE - 1);
    mockCollectLocalSyncData.mockReturnValue({ routines: [] });

    setSyncStatusFromComparison(T_REMOTE);

    expect(getSyncStatus().hasRemoteChanges).toBe(true);
    expect(getSyncStatus().hasLocalChanges).toBe(false);
  });

  it("localLastModified が 0 のとき hasLocalChanges = false", () => {
    mockGetLocalLastModified.mockReturnValue(0);
    mockCollectLocalSyncData.mockReturnValue({ routines: [] });

    setSyncStatusFromComparison(T_REMOTE);

    expect(getSyncStatus().hasLocalChanges).toBe(false);
  });
});
