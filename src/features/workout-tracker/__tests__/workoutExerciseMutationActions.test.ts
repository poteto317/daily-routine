import { createWorkoutExerciseMutationActions } from "../page/workoutExerciseMutationActions";
import {
  addWorkoutExercise,
  renameWorkoutExercise,
  deleteWorkoutExercise,
} from "../storage";
import texts from "../locales/ja.json";

jest.mock("../storage", () => ({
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
    confirm: jest.fn(() => true),
  };
  return { ...context, actions: createWorkoutExerciseMutationActions(context) };
};
beforeEach(() => jest.resetAllMocks());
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
it("削除キャンセル時は既存エラーも含め状態を維持する", () => {
  const { actions, confirm, reload, setError } = setup();
  confirm.mockReturnValue(false);
  expect(actions.remove(exercise)).toBe(false);
  expect(confirm).toHaveBeenCalledWith(
    texts.exercises.confirmDelete.replace("{name}", exercise.name),
  );
  expect(deleteWorkoutExercise).not.toHaveBeenCalled();
  for (const fn of [reload, setError]) expect(fn).not.toHaveBeenCalled();
});
it("削除に成功したら一覧を読み直す", () => {
  const { actions, reload } = setup();
  expect(actions.remove(exercise)).toBe(true);
  expect(deleteWorkoutExercise).toHaveBeenCalledWith("s");
  expect(reload).toHaveBeenCalledTimes(1);
});
it("削除の保存に失敗したら一覧を読み直さない", () => {
  jest.mocked(deleteWorkoutExercise).mockImplementation(() => {
    throw new Error("失敗");
  });
  const { actions, reload } = setup();
  expect(actions.remove(exercise)).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});

it("置換の特殊な文字を含む種目名も確認文にそのまま入る", () => {
  const { actions, confirm } = setup();
  confirm.mockReturnValue(false);
  actions.remove({ ...exercise, name: "A$&B$'C" });
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining("A$&B$'C"));
});
