import { renderHook } from "@testing-library/react";
import type { FormEvent } from "react";
import type { Routine } from "@/types/routine";
import { useRoutineFormSubmitHandler } from "../useRoutineFormSubmitHandler";

const NOW = "2026-12-06T08:00:00.000Z";
const EXISTING_START = "2026-11-01T08:00:00.000Z";

type SubmitParams = Parameters<typeof useRoutineFormSubmitHandler>[0];

const setupSubmit = (
  overrides: Partial<Omit<SubmitParams, "onSubmit">> = {},
) => {
  const onSubmit = jest.fn();
  const preventDefault = jest.fn();
  const event: Pick<FormEvent, "preventDefault"> = { preventDefault };
  const { result } = renderHook(() =>
    useRoutineFormSubmitHandler({
      title: "朝の散歩",
      category: "health",
      daysOfWeek: [1, 3],
      startTime: "07:15",
      duration: "",
      description: "公園まで",
      notificationMinutes: "12",
      weeklyGoalTarget: "3",
      defaultDurationMinutes: 45,
      hasConflict: false,
      ...overrides,
      onSubmit,
    }),
  );

  return {
    ...result.current,
    submit: () => result.current.handleSubmit(event as unknown as FormEvent),
    preventDefault,
    onSubmit,
  };
};

describe("useRoutineFormSubmitHandler", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(NOW));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("曜日が選ばれていない場合は既定動作を止めて送信しない", () => {
    const form = setupSubmit({ daysOfWeek: [] });

    form.submit();

    expect(form.isSubmitDisabled).toBe(true);
    expect(form.preventDefault).toHaveBeenCalledTimes(1);
    expect(form.onSubmit).not.toHaveBeenCalled();
  });

  it("時間帯が重なっている場合は送信しない", () => {
    const form = setupSubmit({ hasConflict: true });

    form.submit();

    expect(form.preventDefault).toHaveBeenCalledTimes(1);
    expect(form.onSubmit).not.toHaveBeenCalled();
  });

  it.each(["0", "abc", "8"])(
    "週間目標が %s の場合は送信しない",
    (weeklyGoalTarget) => {
      const form = setupSubmit({ weeklyGoalTarget });

      form.submit();

      expect(form.isWeeklyGoalTargetValid).toBe(false);
      expect(form.preventDefault).toHaveBeenCalledTimes(1);
      expect(form.onSubmit).not.toHaveBeenCalled();
    },
  );

  it("正常な新規入力を設定値で補って送信する", () => {
    const form = setupSubmit();

    form.submit();

    expect(form.preventDefault).toHaveBeenCalledTimes(1);
    expect(form.onSubmit).toHaveBeenCalledTimes(1);
    expect(form.onSubmit).toHaveBeenCalledWith({
      title: "朝の散歩",
      category: "health",
      daysOfWeek: [1, 3],
      startTime: "07:15",
      duration: 45,
      description: "公園まで",
      notificationMinutes: 12,
      isCompleted: false,
      sortOrder: 0,
      groupId: undefined,
      weeklyGoal: { targetPerWeek: 3, startedAt: NOW },
    });
  });

  it("目標回数を維持したタイトル編集で既存の週間目標の開始日時を引き継ぐ", () => {
    const routine: Routine = {
      id: "r1",
      title: "散歩",
      startTime: "07:15",
      duration: 45,
      category: "health",
      daysOfWeek: [1, 3],
      isCompleted: false,
      sortOrder: 0,
      createdAt: EXISTING_START,
      updatedAt: EXISTING_START,
      weeklyGoal: { targetPerWeek: 3, startedAt: EXISTING_START },
    };
    const form = setupSubmit({ routine, title: "朝の散歩" });

    form.submit();

    expect(form.onSubmit).toHaveBeenCalledTimes(1);
    expect(form.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "朝の散歩",
        weeklyGoal: { targetPerWeek: 3, startedAt: EXISTING_START },
      }),
    );
  });
});
