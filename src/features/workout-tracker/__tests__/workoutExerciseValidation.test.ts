import type { WorkoutExercise } from "@/types/routine";
import { validateWorkoutExerciseName } from "../workoutExerciseValidation";

const exercise = (
  overrides: Partial<WorkoutExercise> = {},
): WorkoutExercise => ({
  id: "ex-1",
  name: "ベンチプレス",
  label: "strength",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

describe("validateWorkoutExerciseName", () => {
  it("前後の空白を取り除いた名前を返す", () => {
    expect(validateWorkoutExerciseName("  スクワット  ", "strength", [])).toBe(
      "スクワット",
    );
  });

  it("空文字と空白のみはエラーになる", () => {
    expect(() => validateWorkoutExerciseName("", "strength", [])).toThrow(
      "1〜100文字",
    );
    expect(() => validateWorkoutExerciseName("   ", "strength", [])).toThrow(
      "1〜100文字",
    );
  });

  it("100文字ちょうどは通り、101文字はエラーになる", () => {
    expect(
      validateWorkoutExerciseName("あ".repeat(100), "strength", []),
    ).toHaveLength(100);
    expect(() =>
      validateWorkoutExerciseName("あ".repeat(101), "strength", []),
    ).toThrow("1〜100文字");
  });

  it("同じ種別に同名があるとエラーになる", () => {
    expect(() =>
      validateWorkoutExerciseName("ベンチプレス", "strength", [exercise()]),
    ).toThrow("同じ種類に同名の種目があります");
  });

  it("空白を除いたうえで重複を判定する", () => {
    expect(() =>
      validateWorkoutExerciseName(" ベンチプレス ", "strength", [exercise()]),
    ).toThrow("同じ種類に同名の種目があります");
  });

  it("種別が違えば同名でも通る", () => {
    expect(
      validateWorkoutExerciseName("ベンチプレス", "running", [exercise()]),
    ).toBe("ベンチプレス");
  });

  it("編集中の自分自身は重複判定から除く", () => {
    expect(
      validateWorkoutExerciseName(
        "ベンチプレス",
        "strength",
        [exercise()],
        "ex-1",
      ),
    ).toBe("ベンチプレス");
  });
});
