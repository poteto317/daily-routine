import { setupSyncTestEnvironment } from "./sync.test.utils";
import { setCurrentUserId } from "@/lib/storage/core";
import { saveSyncedContentHash } from "../sync/syncedContentHash";
import type { setSyncStatus } from "../sync/statusStore";
import * as syncedContentHash from "../sync/syncedContentHash";
import * as localData from "../sync/localData";
import { refreshSyncStatusFromStoredRemote } from "../sync";
const WAIT_MS = 300;

let saveSyncedContentHashIsolated = saveSyncedContentHash;
let setSyncStatusIsolated: typeof setSyncStatus = () => {
  throw new Error("status store not loaded");
};
let setCurrentUserIdIsolated = setCurrentUserId;
let refreshSyncStatusFromStoredRemoteIsolated =
  refreshSyncStatusFromStoredRemote;

const loadSchedule = async () => {
  let scheduleRefreshSyncStatusFromStoredRemote: () => void = () => {
    throw new Error("schedule not loaded");
  };
  await jest.isolateModulesAsync(async () => {
    const local = await import("../sync/localData");
    mockCollectLocalSyncData = local.collectLocalSyncData as jest.Mock;
    (local.getLocalLastModified as jest.Mock).mockReturnValue(T_LOCAL_NEWER);
    saveSyncedContentHashIsolated = (await import("../sync/syncedContentHash"))
      .saveSyncedContentHash;
    setSyncStatusIsolated = (await import("../sync/statusStore")).setSyncStatus;
    setCurrentUserIdIsolated = (await import("@/lib/storage/core"))
      .setCurrentUserId;
    refreshSyncStatusFromStoredRemoteIsolated = (
      await import("../sync/remoteStatus")
    ).refreshSyncStatusFromStoredRemote;
    scheduleRefreshSyncStatusFromStoredRemote = (
      await import("../sync/scheduleRefreshSyncStatus")
    ).scheduleRefreshSyncStatusFromStoredRemote;
  });
  return scheduleRefreshSyncStatusFromStoredRemote;
};

jest.mock("../sync/localData", () => ({
  collectLocalSyncData: jest.fn(),
  getLocalLastModified: jest.fn(),
  saveSyncDataToLocal: jest.fn(),
  hasLocalData: jest.fn(),
}));

let mockCollectLocalSyncData = localData.collectLocalSyncData as jest.Mock;
const mockGetLocalLastModified = localData.getLocalLastModified as jest.Mock;

const T_REMOTE = 1_000_000;
const T_LOCAL_NEWER = 1_000_001;

const buildLargeFixture = () => {
  const routines = Array.from({ length: 80 }, (_, i) => ({
    id: `r${i}`,
    title: `routine-${i}-${"x".repeat(40)}`,
    history: Array.from({ length: 30 }, (__, d) => ({
      date: `2024-01-${String((d % 28) + 1).padStart(2, "0")}`,
      done: d % 2 === 0,
    })),
  }));
  return { routines, settings: { theme: "auto" as const } };
};

describe("scheduleRefreshSyncStatusFromStoredRemote", () => {
  let scheduleRefreshSyncStatusFromStoredRemote: () => void;

  beforeEach(async () => {
    setupSyncTestEnvironment();
    jest.clearAllMocks();
    localStorage.clear();
    jest.useFakeTimers();
    scheduleRefreshSyncStatusFromStoredRemote = await loadSchedule();
    setCurrentUserIdIsolated("user-1");

    const fixture = buildLargeFixture();
    mockGetLocalLastModified.mockReturnValue(T_LOCAL_NEWER);
    mockCollectLocalSyncData.mockReturnValue(fixture);
    saveSyncedContentHashIsolated(fixture);
    setSyncStatusIsolated({
      remoteLastModified: T_REMOTE,
      localLastModified: T_LOCAL_NEWER,
      hasLocalChanges: true,
    });
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it("R2: 間隔 50ms×5（span < 1000）は末尾から 299ms で 0・300ms で hash 1 回", () => {
    for (let i = 0; i < 5; i++) {
      scheduleRefreshSyncStatusFromStoredRemote();
      if (i < 4) jest.advanceTimersByTime(50);
    }

    mockCollectLocalSyncData.mockClear();
    jest.advanceTimersByTime(WAIT_MS - 1);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(0);
    jest.advanceTimersByTime(1);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("R3: t=0..900 の 100ms 間隔 → t=999 で 0・t=1000 で 1。続けて 100ms 間隔なら t=2100 で 2", () => {
    for (let t = 0; t <= 900; t += 100) {
      scheduleRefreshSyncStatusFromStoredRemote();
      if (t < 900) jest.advanceTimersByTime(100);
    }

    mockCollectLocalSyncData.mockClear();
    jest.advanceTimersByTime(99); // t=999
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(0);
    jest.advanceTimersByTime(1); // t=1000
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);

    // 次通知 t=1100 から 100ms 間隔で継続（待ちは張り直しされ、maxWait が t=2100 で勝つ）
    for (let t = 1100; t <= 2000; t += 100) {
      jest.advanceTimersByTime(100);
      scheduleRefreshSyncStatusFromStoredRemote();
    }

    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1); // t=2000
    // maxWait 起点は t=1100 → 残り 100ms。99 でまだ 1、+1 で t=2100 に 2
    jest.advanceTimersByTime(99);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(2);
  });

  it("t=0 で即時実行しない", () => {
    mockCollectLocalSyncData.mockClear();
    scheduleRefreshSyncStatusFromStoredRemote();
    expect(mockCollectLocalSyncData).not.toHaveBeenCalled();
  });

  it("再 schedule すると 299/300 で 0/1（L-108）", () => {
    scheduleRefreshSyncStatusFromStoredRemote();
    mockCollectLocalSyncData.mockClear();
    jest.advanceTimersByTime(WAIT_MS - 1);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(0);
    jest.advanceTimersByTime(1);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);
  });

  it("発火前に userId が変わると refresh しない", () => {
    scheduleRefreshSyncStatusFromStoredRemote();
    mockCollectLocalSyncData.mockClear();
    setCurrentUserIdIsolated(null);
    jest.advanceTimersByTime(WAIT_MS);
    expect(mockCollectLocalSyncData).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it("窓の途中で userId が変わり再 schedule すると旧 maxWait は捨て新窓で 1 回", () => {
    scheduleRefreshSyncStatusFromStoredRemote();
    jest.advanceTimersByTime(500);
    mockCollectLocalSyncData.mockClear();

    setCurrentUserIdIsolated("user-2");
    const fixture2 = buildLargeFixture();
    mockCollectLocalSyncData.mockReturnValue(fixture2);
    saveSyncedContentHashIsolated(fixture2);
    scheduleRefreshSyncStatusFromStoredRemote();

    // 新窓の WAIT（300）で 1 回。旧 maxWait が残っていればさらに 200ms 後（元 t=1000）にも走る
    jest.advanceTimersByTime(WAIT_MS);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(200);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);
  });

  it("計測: 即時 N 回は collect N、schedule N 回+静穏は 1（bytes/ms 記録）", async () => {
    const fixture = buildLargeFixture();
    const N = 5;

    mockCollectLocalSyncData.mockClear();
    for (let i = 0; i < N; i++) {
      refreshSyncStatusFromStoredRemoteIsolated();
    }
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(N);

    jest.useRealTimers();
    const t0 = performance.now();
    const once = syncedContentHash.computeContentHash(fixture);
    const elapsedMs = performance.now() - t0;
    const bytes = JSON.stringify(fixture).length;
    jest.useFakeTimers();

    scheduleRefreshSyncStatusFromStoredRemote = await loadSchedule();
    setCurrentUserIdIsolated("user-1");
    mockCollectLocalSyncData.mockReturnValue(fixture);
    saveSyncedContentHashIsolated(fixture);
    setSyncStatusIsolated({
      remoteLastModified: T_REMOTE,
      localLastModified: T_LOCAL_NEWER,
      hasLocalChanges: true,
    });
    mockCollectLocalSyncData.mockClear();
    for (let i = 0; i < N; i++) {
      scheduleRefreshSyncStatusFromStoredRemote();
      if (i < N - 1) jest.advanceTimersByTime(50);
    }
    jest.advanceTimersByTime(WAIT_MS);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);

    expect(bytes).toBeGreaterThan(1000);
    expect(elapsedMs).toBeGreaterThanOrEqual(0);
    expect(once).toEqual(expect.any(Number));
    // 記録: 改善前 collect N=${N} / 改善後 1 / bytes=${bytes} / 1回hashMs=${elapsedMs}
    expect(`bytes=${bytes};hashMs=${elapsedMs}`).toMatch(/^bytes=\d+;hashMs=/);
  });
});
