import { isHoliday } from "@/lib/holidays";
import { HOLIDAY_DAY_VALUE, type Routine } from "@/types/routine";
import { buildDailyHistoryEntry } from "../storageDailyHistory";

jest.mock("@/lib/holidays", () => ({
  isHoliday: jest.fn(),
}));

const mockIsHoliday = isHoliday as jest.MockedFunction<typeof isHoliday>;

const createRoutine = (overrides: Partial<Routine>): Routine => ({
  id: "routine-1",
  title: "Morning Run",
  startTime: "07:00",
  duration: 30,
  category: "health",
  daysOfWeek: [1],
  isCompleted: false,
  sortOrder: 0,
  createdAt: "2026-03-07T00:00:00.000Z",
  updatedAt: "2026-03-07T00:00:00.000Z",
  ...overrides,
});

describe("storageDailyHistory", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsHoliday.mockReturnValue(false);
  });

  it("平日は曜日番号のルーティンだけを履歴にする", () => {
    const mondayRoutine = createRoutine({ id: "monday", daysOfWeek: [1] });
    const holidayRoutine = createRoutine({
      id: "holiday",
      daysOfWeek: [HOLIDAY_DAY_VALUE],
    });

    expect(
      buildDailyHistoryEntry("2026-03-02", [], [
        mondayRoutine,
        holidayRoutine,
      ]).routineSnapshots.map((snapshot) => snapshot.id),
    ).toEqual(["monday"]);
  });

  it("祝日は祝日用の曜日値のルーティンだけを履歴にする", () => {
    mockIsHoliday.mockReturnValue(true);
    const mondayRoutine = createRoutine({ id: "monday", daysOfWeek: [1] });
    const holidayRoutine = createRoutine({
      id: "holiday",
      daysOfWeek: [HOLIDAY_DAY_VALUE],
    });

    expect(
      buildDailyHistoryEntry("2026-01-01", [], [
        mondayRoutine,
        holidayRoutine,
      ]).routineSnapshots.map((snapshot) => snapshot.id),
    ).toEqual(["holiday"]);
  });

  it("対象日のルーティンだけを履歴対象として抽出する", () => {
    const mondayRoutine = createRoutine({ id: "monday", daysOfWeek: [1] });
    const holidayRoutine = createRoutine({
      id: "holiday",
      daysOfWeek: [HOLIDAY_DAY_VALUE],
    });

    expect(
      buildDailyHistoryEntry("2026-03-02", [], [
        mondayRoutine,
        holidayRoutine,
      ]).routineSnapshots,
    ).toEqual([
      {
        id: "monday",
        title: "Morning Run",
        category: "health",
        startTime: "07:00",
      },
    ]);
  });

  it("祝日は祝日ルーティンを履歴対象として抽出する", () => {
    mockIsHoliday.mockReturnValue(true);
    const mondayRoutine = createRoutine({ id: "monday", daysOfWeek: [1] });
    const holidayRoutine = createRoutine({
      id: "holiday",
      daysOfWeek: [HOLIDAY_DAY_VALUE],
    });

    expect(
      buildDailyHistoryEntry("2026-01-01", [], [
        mondayRoutine,
        holidayRoutine,
      ]).routineSnapshots.map((snapshot) => snapshot.id),
    ).toEqual(["holiday"]);
  });

  it("履歴用のスナップショットに必要な項目だけを含める", () => {
    const routine = createRoutine({
      id: "routine-42",
      title: "Deep Work",
      category: "work",
      startTime: "09:30",
    });

    expect(
      buildDailyHistoryEntry("2026-03-02", [], [routine]).routineSnapshots,
    ).toEqual([
      {
        id: "routine-42",
        title: "Deep Work",
        category: "work",
        startTime: "09:30",
      },
    ]);
  });

  it("週間目標とグループIDを履歴スナップショットへ保存する", () => {
    const routine = createRoutine({
      id: "monday",
      groupId: "exercise",
      weeklyGoal: {
        targetPerWeek: 3,
        startedAt: "2026-03-02T00:00:00.000Z",
      },
    });

    expect(
      buildDailyHistoryEntry("2026-03-02", [], [routine]).routineSnapshots,
    ).toEqual([
      {
        id: "monday",
        title: "Morning Run",
        category: "health",
        startTime: "07:00",
        groupId: "exercise",
        weeklyGoal: {
          targetPerWeek: 3,
          startedAt: "2026-03-02T00:00:00.000Z",
        },
      },
    ]);
  });

  it("日次履歴エントリを組み立てる", () => {
    const routine = createRoutine({ id: "routine-7", daysOfWeek: [1] });

    expect(
      buildDailyHistoryEntry("2026-03-02", ["routine-7"], [routine]),
    ).toEqual({
      date: "2026-03-02",
      completedRoutineIds: ["routine-7"],
      routineSnapshots: [
        {
          id: "routine-7",
          title: "Morning Run",
          category: "health",
          startTime: "07:00",
        },
      ],
    });
  });
});
