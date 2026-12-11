import { setupSyncTestEnvironment } from "./sync.test.utils";
import { setCurrentUserId } from "@/lib/storage/core";
import { saveSyncedContentHash } from "../sync/syncedContentHash";
import * as syncedContentHash from "../sync/syncedContentHash";
import * as localData from "../sync/localData";
import { setSyncStatus } from "../sync/statusStore";
import { refreshSyncStatusFromStoredRemote } from "../sync";
import {
  SYNC_STATUS_REFRESH_MAX_WAIT_MS,
  SYNC_STATUS_REFRESH_WAIT_MS,
  cancelScheduledRefreshSyncStatusFromStoredRemote,
  scheduleRefreshSyncStatusFromStoredRemote,
} from "../sync/scheduleRefreshSyncStatus";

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
  beforeEach(() => {
    setupSyncTestEnvironment();
    setCurrentUserId("user-1");
    jest.clearAllMocks();
    localStorage.clear();
    cancelScheduledRefreshSyncStatusFromStoredRemote();
    jest.useFakeTimers();

    const fixture = buildLargeFixture();
    mockGetLocalLastModified.mockReturnValue(T_LOCAL_NEWER);
    mockCollectLocalSyncData.mockReturnValue(fixture);
    saveSyncedContentHash(fixture);
    setSyncStatus({
      remoteLastModified: T_REMOTE,
      localLastModified: T_LOCAL_NEWER,
      hasLocalChanges: true,
    });
  });

  afterEach(() => {
    cancelScheduledRefreshSyncStatusFromStoredRemote();
    jest.useRealTimers();
  });

  it("R2: 間隔 50ms×5（span < 1000）は末尾から 299ms で 0・300ms で hash 1 回", () => {
    for (let i = 0; i < 5; i++) {
      scheduleRefreshSyncStatusFromStoredRemote();
      if (i < 4) jest.advanceTimersByTime(50);
    }

    mockCollectLocalSyncData.mockClear();
    jest.advanceTimersByTime(SYNC_STATUS_REFRESH_WAIT_MS - 1);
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

  it("cancel 後はタイマー 0、再 schedule すると 299/300 で 0/1（L-108）", () => {
    scheduleRefreshSyncStatusFromStoredRemote();
    cancelScheduledRefreshSyncStatusFromStoredRemote();
    expect(jest.getTimerCount()).toBe(0);

    scheduleRefreshSyncStatusFromStoredRemote();
    mockCollectLocalSyncData.mockClear();
    jest.advanceTimersByTime(SYNC_STATUS_REFRESH_WAIT_MS - 1);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(0);
    jest.advanceTimersByTime(1);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);
  });

  it("発火前に userId が変わると refresh しない", () => {
    scheduleRefreshSyncStatusFromStoredRemote();
    mockCollectLocalSyncData.mockClear();
    setCurrentUserId(null);
    jest.advanceTimersByTime(SYNC_STATUS_REFRESH_WAIT_MS);
    expect(mockCollectLocalSyncData).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it("窓の途中で userId が変わり再 schedule すると旧 maxWait は捨て新窓で 1 回", () => {
    scheduleRefreshSyncStatusFromStoredRemote();
    jest.advanceTimersByTime(500);
    mockCollectLocalSyncData.mockClear();

    setCurrentUserId("user-2");
    const fixture2 = buildLargeFixture();
    mockCollectLocalSyncData.mockReturnValue(fixture2);
    saveSyncedContentHash(fixture2);
    scheduleRefreshSyncStatusFromStoredRemote();

    // 新窓の WAIT（300）で 1 回。旧 maxWait が残っていればさらに 200ms 後（元 t=1000）にも走る
    jest.advanceTimersByTime(SYNC_STATUS_REFRESH_WAIT_MS);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(200);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);
  });

  it("計測: 即時 N 回は collect N、schedule N 回+静穏は 1（bytes/ms 記録）", () => {
    const fixture = buildLargeFixture();
    const N = 5;

    mockCollectLocalSyncData.mockClear();
    for (let i = 0; i < N; i++) {
      refreshSyncStatusFromStoredRemote();
    }
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(N);

    jest.useRealTimers();
    const t0 = performance.now();
    const once = syncedContentHash.computeContentHash(fixture);
    const elapsedMs = performance.now() - t0;
    const bytes = JSON.stringify(fixture).length;
    jest.useFakeTimers();

    cancelScheduledRefreshSyncStatusFromStoredRemote();
    mockCollectLocalSyncData.mockClear();
    for (let i = 0; i < N; i++) {
      scheduleRefreshSyncStatusFromStoredRemote();
      if (i < N - 1) jest.advanceTimersByTime(50);
    }
    jest.advanceTimersByTime(SYNC_STATUS_REFRESH_WAIT_MS);
    expect(mockCollectLocalSyncData).toHaveBeenCalledTimes(1);

    expect(bytes).toBeGreaterThan(1000);
    expect(elapsedMs).toBeGreaterThanOrEqual(0);
    expect(once).toEqual(expect.any(Number));
    // 記録: 改善前 collect N=${N} / 改善後 1 / bytes=${bytes} / 1回hashMs=${elapsedMs}
    expect(`bytes=${bytes};hashMs=${elapsedMs}`).toMatch(/^bytes=\d+;hashMs=/);
  });
});
