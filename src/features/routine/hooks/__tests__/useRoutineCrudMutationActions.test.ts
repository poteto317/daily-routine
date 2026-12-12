import { renderHook } from "@testing-library/react";
import type { RunAndSync } from "../routineMutationCoordinator";
import type { RoutineBatchCreateInput } from "../routineStateModel";
import { makeRoutine } from "./routineGroup.test-utils";

type RoutineMutation = Parameters<RunAndSync>[0];

jest.mock("../useRoutineCrudMutations", () => ({
  useRoutineCrudMutations: jest.fn(),
}));

import { useRoutineCrudMutations } from "../useRoutineCrudMutations";
import { useRoutineCrudMutationActions } from "../useRoutineCrudMutationActions";

describe("useRoutineCrudMutationActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("runner を組み立てて CRUD hook に委譲する", () => {
    const crudMutations = {
      addRoutine: jest.fn(),
      addRoutines: jest.fn(),
      updateRoutine: jest.fn(),
      deleteRoutine: jest.fn(),
      deleteRoutineGroup: jest.fn(),
      replaceRoutinesForDays: jest.fn(),
    };
    (useRoutineCrudMutations as jest.Mock).mockReturnValue(crudMutations);
    const setRoutines = jest.fn();
    const saveAndSync = jest.fn();
    const routinesRef = { current: [] };

    const { result } = renderHook(() =>
      useRoutineCrudMutationActions(setRoutines, saveAndSync, routinesRef),
    );

    expect(useRoutineCrudMutations).toHaveBeenCalledWith(expect.any(Function));
    expect(result.current).toBe(crudMutations);
  });

  it("CRUD hook に渡す runner が mutation を同期付きで実行し ref を更新する", () => {
    (useRoutineCrudMutations as jest.Mock).mockReturnValue({});
    const previous = [{ id: "1" }];
    const updated = [{ id: "2" }];
    const setRoutines = jest.fn();
    const saveAndSync = jest.fn();
    const routinesRef = {
      current: previous as unknown as import("@/types/routine").Routine[],
    };

    renderHook(() =>
      useRoutineCrudMutationActions(setRoutines, saveAndSync, routinesRef),
    );

    const runAndSync = (useRoutineCrudMutations as jest.Mock).mock
      .calls[0][0] as (
      mutate: (state: Array<{ id: string }>) => Array<{ id: string }>,
    ) => void;

    runAndSync(() => updated);

    // setRoutines は直接値で呼ばれる（関数型 updater ではない）
    expect(setRoutines).toHaveBeenCalledWith(updated);
    expect(saveAndSync).toHaveBeenCalledWith(updated);
    // routinesRef.current が即座に更新されること
    expect(routinesRef.current).toBe(updated);
  });
});

describe("useRoutineCrudMutations", () => {
  const { useRoutineCrudMutations: useActualRoutineCrudMutations } =
    jest.requireActual<typeof import("../useRoutineCrudMutations")>(
      "../useRoutineCrudMutations",
    );

  const addedRoutine: RoutineBatchCreateInput = {
    title: "ストレッチ",
    startTime: "09:30",
    duration: 15,
    category: "health",
    daysOfWeek: [2, 4],
    isCompleted: false,
  };

  const renderMutations = () => {
    const runAndSync = jest.fn<void, [RoutineMutation]>();
    const { result } = renderHook(() =>
      useActualRoutineCrudMutations(runAndSync),
    );
    return { actions: result.current, runAndSync };
  };

  it("一括追加を同期処理へ渡し、既存と曜日ごとの新規ルーティンを返す", () => {
    const existing = makeRoutine({ id: "existing" });
    const { actions, runAndSync } = renderMutations();

    actions.addRoutines([addedRoutine]);

    expect(runAndSync).toHaveBeenCalledTimes(1);
    const updated = runAndSync.mock.calls[0][0]([existing]);
    expect(updated).toMatchObject([
      existing,
      { title: "ストレッチ", daysOfWeek: [2] },
      { title: "ストレッチ", daysOfWeek: [4] },
    ]);
    expect(updated[0]).toBe(existing);
  });

  it("グループ削除を同期処理へ渡し、指定グループの全要素を除く", () => {
    const first = makeRoutine({ id: "r1", groupId: "target" });
    const second = makeRoutine({
      id: "r2",
      groupId: "target",
      daysOfWeek: [2],
    });
    const kept = makeRoutine({ id: "r3", groupId: "other" });
    const { actions, runAndSync } = renderMutations();

    actions.deleteRoutineGroup("target");

    expect(runAndSync).toHaveBeenCalledTimes(1);
    expect(runAndSync.mock.calls[0][0]([first, kept, second])).toStrictEqual([
      kept,
    ]);
  });

  it("曜日差し替えを同期処理へ渡し、指定曜日のルーティンを入れ替える", () => {
    const removed = makeRoutine({ id: "r1", daysOfWeek: [2] });
    const kept = makeRoutine({ id: "r2", daysOfWeek: [4] });
    const replacement = { ...addedRoutine, title: "ヨガ", daysOfWeek: [5] };
    const { actions, runAndSync } = renderMutations();

    actions.replaceRoutinesForDays([2], [replacement]);

    expect(runAndSync).toHaveBeenCalledTimes(1);
    const updated = runAndSync.mock.calls[0][0]([removed, kept]);
    expect(updated).toMatchObject([kept, { title: "ヨガ", daysOfWeek: [5] }]);
    expect(updated[0]).toBe(kept);
  });
});
