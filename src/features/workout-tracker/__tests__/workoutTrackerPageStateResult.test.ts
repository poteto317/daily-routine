import { createWorkoutTrackerPageStateResult } from "../page/workoutTrackerPageStateResult";

describe("createWorkoutTrackerPageStateResult", () => {
  it("渡されたパラメータをそのまま公開用の形として返す", () => {
    const params = {
      formValues: {
        label: "strength" as const,
        date: "2026-03-01",
        exerciseId: "",
        weightKg: "",
        reps: "",
        sets: "",
        caloriesBurned: "",
      },
      formError: null,
      groups: [],
      setLabel: jest.fn(),
      setDate: jest.fn(),
      setExerciseId: jest.fn(),
      setWeightKg: jest.fn(),
      setReps: jest.fn(),
      setSets: jest.fn(),
      setCaloriesBurned: jest.fn(),
      photoResetKey: 0,
      applyIdentifiedExerciseId: jest.fn(),
      onSubmitAction: jest.fn(),
      onDeleteRecordAction: jest.fn(),
    };

    expect(createWorkoutTrackerPageStateResult(params)).toEqual(params);
  });
});
