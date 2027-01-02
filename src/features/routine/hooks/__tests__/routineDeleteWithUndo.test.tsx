import { act, renderHook } from "@testing-library/react";
import type { Routine } from "@/types/routine";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { makeRoutine } from "../../__tests__/routineFixtures";
import { syncRoutinesToFirebase } from "../../helpers";
import {
  getDailyHistory,
  getDailyProgress,
  getRoutines,
  saveDailyProgress,
  saveRoutines,
} from "../../storage";
import { buildRoutineDeletedMessage } from "../routineDeleteWithUndo";
import { useRoutineCrud } from "../useRoutineCrud";
import { useRoutines } from "../useRoutines";

jest.mock("../../helpers", () => ({
  syncRoutinesToFirebase: jest.fn().mockResolvedValue(true),
}));

const TODAY = "2026-03-02"; // 月曜
const NEXT_DAY = "2026-03-03";
const a = makeRoutine("a", "07:00");
const b = makeRoutine("b", "08:00");

const setup = (routines: Routine[], completedRoutineIds: string[] = []) => {
  saveRoutines(routines);
  saveDailyProgress({
    date: TODAY,
    completedRoutineIds,
    lastResetTime: `${TODAY}T00:00:00.000Z`,
  });
  const { result } = renderHook(() => {
    const ops = useRoutines();
    return { ...ops, ...useRoutineCrud(ops, true) };
  });
  // 保存の知らせを受けた読み直しは、次のタイマーで行われる
  const run = (action: () => void) =>
    act(() => {
      action();
      jest.advanceTimersByTime(1);
    });
  return {
    result,
    remove: (id: string) => run(() => result.current.deleteRoutineAction(id)),
    toggle: (id: string) => run(() => result.current.toggleComplete(id)),
    undo: () => run(() => getUndoOffer()?.undo()),
    completedInState: () =>
      result.current.routines.filter((r) => r.isCompleted).map(({ id }) => id),
  };
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(`${TODAY}T12:00:00+09:00`) });
  localStorage.clear();
  clearUndoOffer();
  jest.mocked(syncRoutinesToFirebase).mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

describe("buildRoutineDeletedMessage", () => {
  it("1 件なら名前だけ、複数なら曜日（祝日を含む）も出す", () => {
    const routine = { ...a, title: "朝活" };
    expect(buildRoutineDeletedMessage([routine])).toBe(
      "「朝活」を削除しました",
    );
    expect(
      buildRoutineDeletedMessage([routine, { ...routine, daysOfWeek: [7] }]),
    ).toBe("「朝活」（月・祝）を削除しました");
  });

  it("名前の中の置き換え用の文字列は、そのまま出す", () => {
    expect(buildRoutineDeletedMessage([{ ...a, title: "{days}$&" }])).toBe(
      "「{days}$&」を削除しました",
    );
  });
});

describe("ルーティンの削除と元に戻す", () => {
  it("曜日違いのグループを確認なしでまとめて消し、元の順番に戻して同期する", () => {
    const confirm = jest.spyOn(window, "confirm");
    const routines = [
      { ...a, groupId: "g" },
      b,
      { ...a, id: "a-holiday", groupId: "g", daysOfWeek: [7] },
    ];
    const { result, remove, undo } = setup(routines);

    remove("a");

    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
    expect(getRoutines()).toEqual([b]);
    expect(result.current.routines).toEqual([b]);
    expect(getUndoOffer()?.message).toBe(
      "「Routine a」（月・祝）を削除しました",
    );

    undo();

    expect(getRoutines()).toEqual(routines);
    expect(result.current.routines).toEqual(routines);
    expect(jest.mocked(syncRoutinesToFirebase).mock.lastCall?.[0]).toEqual(
      routines,
    );
  });

  it("別のルーティンの完了を切り替えてから戻しても、進捗・履歴・画面の完了が戻る", () => {
    const { remove, toggle, undo, completedInState } = setup([a, b], ["a"]);
    expect(completedInState()).toEqual(["a"]);

    remove("a");
    toggle("b");
    expect(getDailyProgress()?.completedRoutineIds).toEqual(["b"]);
    undo();

    expect(getDailyProgress()).toMatchObject({
      date: TODAY,
      completedRoutineIds: ["b", "a"],
    });
    const history = getDailyHistory(TODAY);
    expect(history?.completedRoutineIds).toEqual(["b", "a"]);
    expect(history?.routineSnapshots.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(completedInState()).toEqual(["a", "b"]);
  });

  it("日付が変わっていたら、ルーティンだけ戻して進捗には足さない", () => {
    const { remove, toggle, undo, completedInState } = setup([a, b], ["a"]);
    remove("a");
    jest.setSystemTime(new Date(`${NEXT_DAY}T12:00:00+09:00`));
    toggle("b");

    undo();

    expect(getRoutines()).toEqual([a, b]);
    expect(getDailyProgress()).toMatchObject({
      date: NEXT_DAY,
      completedRoutineIds: ["b"],
    });
    expect(completedInState()).toEqual(["b"]);
  });
});
