import type { Routine, RoutinePreset } from "@/types/routine";
import { replaceRoutinesForDaysInState } from "@/features/routine/hooks/routineCrudActions";
import { applyPresetSelection } from "../presetApplyWorkflow";
import { createRoutineFixture } from "./storageTestFixtures";

describe("applyPresetSelection", () => {
  it("空テンプレートのプリセットを適用しても対象曜日の既存ルーティンを削除しない", () => {
    const emptyPreset: RoutinePreset = {
      id: "empty-preset",
      name: "空プリセット",
      routineTemplates: [],
      createdAt: "2026-03-07T00:00:00.000Z",
      updatedAt: "2026-03-07T00:00:00.000Z",
    };
    const originalRoutines = [createRoutineFixture({ daysOfWeek: [1] })];
    let currentRoutines: Routine[] = originalRoutines;

    const confirmReplace = jest.fn();
    const result = applyPresetSelection({
      currentRoutines,
      confirmReplace,
      presets: [emptyPreset],
      selectedPresetId: emptyPreset.id,
      selectedDays: new Set([1]),
      onApplyPreset: (routineInputs, targetDays) => {
        currentRoutines = replaceRoutinesForDaysInState(
          currentRoutines,
          targetDays,
          routineInputs,
        );
      },
    });

    expect(result.applied).toBe(false);
    expect(result.failureReason).toBe("empty-preset");
    expect(currentRoutines).toEqual(originalRoutines);
    expect(confirmReplace).not.toHaveBeenCalled();
  });

  const preset: RoutinePreset = {
    id: "morning",
    name: "朝",
    routineTemplates: [
      { title: "朝食", startTime: "07:00", duration: 30, category: "life" },
    ],
    createdAt: "2026-03-07T00:00:00.000Z",
    updatedAt: "2026-03-07T00:00:00.000Z",
  };
  const apply = (
    currentRoutines: Routine[],
    selectedDays: number[],
    confirmed: boolean,
  ) => {
    const onApplyPreset = jest.fn();
    const confirmReplace = jest.fn().mockReturnValue(confirmed);
    const result = applyPresetSelection({
      currentRoutines,
      confirmReplace,
      presets: [preset],
      selectedPresetId: preset.id,
      selectedDays: new Set(selectedDays),
      onApplyPreset,
    });
    return { result, onApplyPreset, confirmReplace };
  };
  const existing = [
    createRoutineFixture({ id: "mon", daysOfWeek: [1] }),
    createRoutineFixture({ id: "tue", daysOfWeek: [2] }),
    createRoutineFixture({ id: "wed", daysOfWeek: [3] }),
  ];

  it("消えるルーティンがあるときは、その曜日と件数を添えて確認してから適用する", () => {
    const { result, onApplyPreset, confirmReplace } = apply(
      existing,
      [5, 2, 1],
      true,
    );

    expect(confirmReplace).toHaveBeenCalledWith({
      presetName: "朝",
      days: [1, 2],
      routineCount: 2,
    });
    expect(onApplyPreset).toHaveBeenCalledTimes(1);
    expect(result.applied).toBe(true);
  });

  it("確認を取り消したら適用しない", () => {
    const { result, onApplyPreset } = apply(existing, [1], false);

    expect(onApplyPreset).not.toHaveBeenCalled();
    expect(result.failureReason).toBe("cancelled");
  });

  it("適用先にルーティンがなければ確認せずに適用する", () => {
    const { result, onApplyPreset, confirmReplace } = apply(
      existing,
      [5],
      false,
    );

    expect(confirmReplace).not.toHaveBeenCalled();
    expect(onApplyPreset).toHaveBeenCalledTimes(1);
    expect(result.applied).toBe(true);
  });
});
