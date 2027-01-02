import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { createWorkoutExerciseMutationActions } from "../page/workoutExerciseMutationActions";
import {
  addWorkoutExercise,
  renameWorkoutExercise,
  deleteWorkoutExercise,
  getWorkoutExercises,
  saveWorkoutExercises,
} from "../storage";
import texts from "../locales/ja.json";

jest.mock("../storage", () => ({
  ...jest.requireActual("../storage"),
  addWorkoutExercise: jest.fn(),
  renameWorkoutExercise: jest.fn(),
  deleteWorkoutExercise: jest.fn(),
}));
const exercise = {
  id: "s",
  name: "ベンチ",
  label: "strength" as const,
  createdAt: "",
  updatedAt: "",
};
const setup = () => {
  const context = {
    label: "strength" as const,
    reload: jest.fn(),
    setError: jest.fn(),
  };
  return { ...context, actions: createWorkoutExerciseMutationActions(context) };
};
beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
  clearUndoOffer();
});
it("追加成功時に一覧とエラーを更新する", () => {
  jest.mocked(addWorkoutExercise).mockReturnValue(exercise);
  const { actions, reload, setError } = setup();
  expect(actions.add("ベンチ")).toBe(true);
  expect(addWorkoutExercise).toHaveBeenCalledWith({
    name: "ベンチ",
    label: "strength",
  });
  expect(reload).toHaveBeenCalledTimes(1);
  expect(setError).toHaveBeenCalledWith(null);
});
it.each([new Error("保存エラー"), "failure"])(
  "追加失敗時は一覧を変えずエラーを通知する: %s",
  (error) => {
    jest.mocked(addWorkoutExercise).mockImplementation(() => {
      throw error;
    });
    const { actions, reload, setError } = setup();
    expect(actions.add("ベンチ")).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(setError).toHaveBeenCalledWith(
      error instanceof Error ? error.message : texts.exercises.saveFailed,
    );
  },
);
it("改名成功時に一覧を読み直す", () => {
  const { actions, reload } = setup();
  expect(actions.rename("s", "プレス")).toBe(true);
  expect(renameWorkoutExercise).toHaveBeenCalledWith("s", "プレス");
  expect(reload).toHaveBeenCalledTimes(1);
});
it.each(["ベンチ", "A$&B$'C"])(
  "種目 %s を削除して一覧を読み直し、元に戻せる",
  (name) => {
    jest
      .mocked(deleteWorkoutExercise)
      .mockImplementation(
        jest.requireActual<typeof import("../storage")>("../storage")
          .deleteWorkoutExercise,
      );
    const stored = [{ ...exercise, name }];
    saveWorkoutExercises(stored);
    const { actions, reload } = setup();

    expect(actions.remove(stored[0])).toBe(true);
    expect(getWorkoutExercises()).toEqual([]);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(getUndoOffer()?.message).toBe(
      `「${name}」を削除しました（過去の運動記録は残ります）`,
    );

    expect(getUndoOffer()?.undo()).toBe("restored");
    expect(getWorkoutExercises()).toEqual(stored);
    expect(reload).toHaveBeenCalledTimes(2);
  },
);
it.each([
  ["追加", (a: ReturnType<typeof setup>["actions"]) => a.add("ベンチ")],
  ["改名", (a: ReturnType<typeof setup>["actions"]) => a.rename("t", "ベンチ")],
])(
  "削除した後に%sしたら、同名にならないように提案を取り下げる",
  (_label, act) => {
    saveWorkoutExercises([exercise]);
    jest.mocked(deleteWorkoutExercise).mockImplementation(() => {
      saveWorkoutExercises([]);
    });
    const { actions } = setup();
    actions.remove(exercise);
    expect(getUndoOffer()).not.toBeNull();
    act(actions);
    expect(getUndoOffer()).toBeNull();
  },
);
it("削除の保存に失敗したら一覧を読み直さず、元に戻す提案も出さない", () => {
  jest.mocked(deleteWorkoutExercise).mockImplementation(() => {
    throw new Error("失敗");
  });
  const { actions, reload, setError } = setup();
  expect(actions.remove(exercise)).toBe(false);
  expect(reload).not.toHaveBeenCalled();
  expect(setError).toHaveBeenCalledWith("失敗");
  expect(getUndoOffer()).toBeNull();
});
