import { act, renderHook } from "@testing-library/react";
import { HOLIDAY_DAY_VALUE } from "@/types/routine";
import { getDailyHistory, getDailyProgress, saveRoutines } from "../../storage";
import { useRoutineCompletionToggleMutation } from "../useRoutineCompletionToggleMutation";
import { useRoutineQueries } from "../useRoutineQueries";
import { makeRoutine } from "./routineGroup.test-utils";

describe("ルーティンの表示と完了記録は同じ日本時間の日付を使う", () => {
  afterEach(() => {
    jest.useRealTimers();
    localStorage.clear();
  });

  it.each([
    // UTC 時刻、JST の当日、前日、表示対象
    ["2026-08-12T14:59:59.999Z", "2026-08-12", "2026-08-11", "水"],
    ["2026-08-12T15:00:00.000Z", "2026-08-13", "2026-08-12", "木"],
    ["2026-08-12T22:00:00.000Z", "2026-08-13", "2026-08-12", "木"],
    ["2026-08-10T15:00:00.000Z", "2026-08-11", "2026-08-10", "祝"],
  ])("%s の一覧と履歴を %s に揃える", (utc, today, yesterday, id) => {
    jest.useFakeTimers().setSystemTime(new Date(utc));
    const routines = [
      makeRoutine({ id: "月", daysOfWeek: [1] }),
      makeRoutine({ id: "火", daysOfWeek: [2] }),
      makeRoutine({ id: "水", daysOfWeek: [3] }),
      makeRoutine({ id: "木", daysOfWeek: [4] }),
      makeRoutine({ id: "祝", daysOfWeek: [HOLIDAY_DAY_VALUE] }),
    ];
    saveRoutines(routines);
    const ref = { current: routines };
    const { result } = renderHook(() => ({
      queries: useRoutineQueries(routines),
      toggle: useRoutineCompletionToggleMutation(jest.fn(), ref),
    }));

    const visible = result.current.queries.getTodayRoutines();
    expect(visible.map((routine) => routine.id)).toEqual([id]);
    act(() => result.current.toggle(visible[0].id));

    const progress = { date: today, completedRoutineIds: [id] };
    expect(getDailyProgress()).toMatchObject(progress);
    expect(getDailyHistory(today)).toMatchObject({
      ...progress,
      routineSnapshots: [{ id }],
    });
    expect(getDailyHistory(yesterday)).toBeNull();
  });
});
