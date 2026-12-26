import { renderHook, act } from "@testing-library/react";
import type { Routine } from "@/types/routine";

jest.mock("../routineLifecycleState", () => ({
  initializeRoutineStateWithMeta: jest.fn(),
}));

jest.mock("../routinePersistenceSync", () => ({
  saveAndSyncRoutines: jest.fn(),
}));

jest.mock("../useRoutineStateSync", () => ({
  useRoutineStateSync: jest.fn(),
}));

jest.mock("../useRoutineMutations", () => ({
  useRoutineMutations: jest.fn(),
}));

jest.mock("../useRoutineQueries", () => ({
  useRoutineQueries: jest.fn(),
}));

jest.mock("../useRoutinesResult", () => ({
  createUseRoutinesResult: jest.fn(),
}));

jest.mock("@/features/settings/storage", () => ({
  DEFAULT_SETTINGS: { backgroundRefreshIntervalMinutes: 30 },
  getSettings: jest.fn(() => ({ backgroundRefreshIntervalMinutes: 30 })),
  SETTINGS_UPDATED_EVENT: "settings-updated",
}));

jest.mock("@/lib/storage/core", () => ({
  getCurrentUserId: () => "routine-owner",
  markLocalDataChanged: jest.fn(),
}));

import { initializeRoutineStateWithMeta } from "../routineLifecycleState";
import { saveAndSyncRoutines } from "../routinePersistenceSync";
import { createUseRoutinesResult } from "../useRoutinesResult";
import { useRoutineMutations } from "../useRoutineMutations";
import { useRoutineQueries } from "../useRoutineQueries";
import { useRoutineStateSync } from "../useRoutineStateSync";
import { getSettings } from "@/features/settings/storage";
import { markLocalDataChanged } from "@/lib/storage/core";
import { useRoutines } from "../useRoutines";

const mockRoutines: Routine[] = [
  {
    id: "1",
    title: "Morning",
    startTime: "09:00",
    duration: 30,
    category: "health",
    daysOfWeek: [1],
    isCompleted: false,
    description: "",
    notificationMinutes: 10,
    sortOrder: 0,
    createdAt: "2024-01-01",
    updatedAt: "2024-01-01",
  },
];

describe("useRoutines", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (initializeRoutineStateWithMeta as jest.Mock).mockReturnValue({
      routines: mockRoutines,
      didRepairOrMigrate: false,
    });
    (useRoutineMutations as jest.Mock).mockReturnValue({
      addRoutine: jest.fn(),
      updateRoutine: jest.fn(),
      deleteRoutine: jest.fn(),
      deleteRoutineGroup: jest.fn(),
      replaceRoutinesForDays: jest.fn(),
      toggleComplete: jest.fn(),
      reorderRoutines: jest.fn(),
    });
    (useRoutineQueries as jest.Mock).mockReturnValue({
      getTodayRoutines: jest.fn(),
      getRoutinesByDayOfWeek: jest.fn(),
      getHolidayRoutines: jest.fn(),
      getIsTodayHoliday: jest.fn(),
    });
    (createUseRoutinesResult as jest.Mock).mockImplementation(
      ({ mutations, queries, routines }) => ({
        routines,
        ...mutations,
        ...queries,
      }),
    );
  });

  it("state sync, mutations, queries, result builder を compose する", () => {
    const { result } = renderHook(() => useRoutines());

    expect(useRoutineStateSync).toHaveBeenCalledWith(
      expect.any(Function),
      mockRoutines,
      1800000,
    );
    expect(useRoutineMutations).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ current: expect.any(Array) }),
    );
    expect(useRoutineQueries).toHaveBeenCalledWith(mockRoutines);
    expect(createUseRoutinesResult).toHaveBeenCalledWith({
      mutations: (useRoutineMutations as jest.Mock).mock.results[0].value,
      queries: (useRoutineQueries as jest.Mock).mock.results[0].value,
      routines: mockRoutines,
    });
    expect(result.current.routines).toEqual(mockRoutines);
  });

  it("mutations に渡す saveAndSync は persistence helper を呼ぶ", () => {
    renderHook(() => useRoutines());

    const saveAndSync = (useRoutineMutations as jest.Mock).mock.calls[0][1] as (
      updated: Routine[],
    ) => void;

    saveAndSync(mockRoutines);

    expect(saveAndSyncRoutines).toHaveBeenCalledWith(
      mockRoutines,
      process.env.NEXT_PUBLIC_FUNCTIONS_URL,
      "routine-owner",
    );
  });

  it("SETTINGS_UPDATED_EVENT 発火後に backgroundRefreshIntervalMs が更新される", () => {
    renderHook(() => useRoutines());

    // 初期ロード時のコールを確認
    expect(useRoutineStateSync).toHaveBeenLastCalledWith(
      expect.any(Function),
      mockRoutines,
      1800000, // 30分 × 60 × 1000
    );

    // 設定が 15分 に変更されたとシミュレート
    (getSettings as jest.Mock).mockReturnValue({
      backgroundRefreshIntervalMinutes: 15,
    });
    act(() => {
      window.dispatchEvent(new Event("settings-updated"));
    });

    expect(useRoutineStateSync).toHaveBeenLastCalledWith(
      expect.any(Function),
      mockRoutines,
      900000, // 15分 × 60 × 1000
    );
  });

  it("backgroundRefreshIntervalMinutes が NaN 相当の値のときデフォルト値にフォールバックする", () => {
    (getSettings as jest.Mock).mockReturnValue({
      backgroundRefreshIntervalMinutes: "broken",
    });

    renderHook(() => useRoutines());

    // DEFAULT_SETTINGS.backgroundRefreshIntervalMinutes = 30 → 1800000ms
    expect(useRoutineStateSync).toHaveBeenCalledWith(
      expect.any(Function),
      mockRoutines,
      1800000,
    );
  });

  it("backgroundRefreshIntervalMinutes が範囲上限（60分）を超えるときクランプされる", () => {
    (getSettings as jest.Mock).mockReturnValue({
      backgroundRefreshIntervalMinutes: 999,
    });

    renderHook(() => useRoutines());

    expect(useRoutineStateSync).toHaveBeenCalledWith(
      expect.any(Function),
      mockRoutines,
      3600000, // 60分 × 60 × 1000（上限）
    );
  });

  it("didRepairOrMigrate が true のとき useEffect で markLocalDataChanged を呼ぶ", () => {
    (initializeRoutineStateWithMeta as jest.Mock).mockReturnValue({
      routines: mockRoutines,
      didRepairOrMigrate: true,
    });

    renderHook(() => useRoutines());

    expect(markLocalDataChanged).toHaveBeenCalledTimes(1);
  });

  it("didRepairOrMigrate が false のとき markLocalDataChanged を呼ばない", () => {
    (initializeRoutineStateWithMeta as jest.Mock).mockReturnValue({
      routines: mockRoutines,
      didRepairOrMigrate: false,
    });

    renderHook(() => useRoutines());

    expect(markLocalDataChanged).not.toHaveBeenCalled();
  });
});
