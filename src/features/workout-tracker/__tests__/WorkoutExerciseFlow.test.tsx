import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { WorkoutTrackerPage } from "../WorkoutTrackerPage";
import {
  addWorkoutExercise,
  deleteWorkoutExercise,
  getWorkoutExercises,
  getAllWorkoutRecords,
  saveWorkoutRecordHistory,
} from "../storage";
import { createExerciseRecord } from "./workoutFixtures";
import texts from "../locales/ja.json";
import { WorkoutExerciseSettingsSection } from "../page/components/WorkoutExerciseSettingsSection";

beforeEach(() => {
  localStorage.clear();
  clearUndoOffer();
});
afterEach(() => {
  localStorage.clear();
  jest.restoreAllMocks();
});
const selectExercise = () =>
  screen.getByRole("combobox", { name: "マシン（種目名）" });
const renderSettings = () => {
  const view = render(<WorkoutExerciseSettingsSection />);
  fireEvent.click(screen.getByText("種目を管理"));
  return view;
};
const row = (name: string) =>
  within(
    screen
      .getByLabelText(`マシン（種目名）を変更：${name}`)
      .closest("li") as HTMLElement,
  );
const history = (name: RegExp) =>
  screen.getByText(name, { ignore: "option, script, style" });

it("設定欄の追加・改名・削除が記録画面へ反映し、記録時の名前が残る", () => {
  let settings = renderSettings();
  fireEvent.change(screen.getByLabelText("新しいマシン（種目名）"), {
    target: { value: "ベンチ" },
  });
  fireEvent.click(screen.getByRole("button", { name: "種目を追加" }));
  settings.unmount();
  const id = getWorkoutExercises()[0].id;

  let page = render(<WorkoutTrackerPage />);
  fireEvent.change(selectExercise(), { target: { value: id } });
  fireEvent.change(screen.getByPlaceholderText(texts.form.weightPlaceholder), {
    target: { value: "60" },
  });
  fireEvent.change(screen.getByPlaceholderText(texts.form.repsPlaceholder), {
    target: { value: "10" },
  });
  fireEvent.click(screen.getByRole("button", { name: "追加" }));
  expect(getAllWorkoutRecords()[0]).toMatchObject({
    exerciseId: id,
    exerciseName: "ベンチ",
    weightKg: 60,
  });
  page.unmount();

  settings = renderSettings();
  fireEvent.change(screen.getByLabelText("マシン（種目名）を変更：ベンチ"), {
    target: { value: "胸の日" },
  });
  fireEvent.click(row("ベンチ").getByRole("button", { name: "名前を保存" }));
  settings.unmount();

  page = render(<WorkoutTrackerPage />);
  expect(
    within(selectExercise()).getByRole("option", { name: "胸の日" }),
  ).toBeInTheDocument();
  expect(history(/ベンチ/)).toBeInTheDocument();
  page.unmount();

  settings = renderSettings();
  fireEvent.click(row("胸の日").getByRole("button", { name: "種目を削除" }));
  settings.unmount();

  render(<WorkoutTrackerPage />);
  expect(
    within(selectExercise()).queryByRole("option", { name: "胸の日" }),
  ).not.toBeInTheDocument();
  expect(history(/ベンチ/)).toBeInTheDocument();
});
it("記録画面には管理の操作がなく、設定画面を案内する", () => {
  render(<WorkoutTrackerPage />);

  expect(screen.queryByText("種目を管理")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "種目を追加" }),
  ).not.toBeInTheDocument();
  expect(screen.getByText(texts.exercises.manageHint)).toBeInTheDocument();
});
it("選択中の種目が削除されたら未選択になる", () => {
  const exercise = addWorkoutExercise({ name: "ベンチ", label: "strength" });
  render(<WorkoutTrackerPage />);
  fireEvent.change(selectExercise(), { target: { value: exercise.id } });

  act(() => deleteWorkoutExercise(exercise.id));

  expect(selectExercise()).toHaveValue("");
  fireEvent.click(screen.getByRole("button", { name: "追加" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    texts.form.errorExerciseNameRequired,
  );
  expect(getAllWorkoutRecords()).toEqual([]);
});
it("種別の切替で選択を解除し候補を絞る", () => {
  const strength = addWorkoutExercise({ name: "ベンチ", label: "strength" });
  addWorkoutExercise({ name: "ジョグ", label: "running" });
  render(<WorkoutTrackerPage />);
  fireEvent.change(selectExercise(), { target: { value: strength.id } });
  fireEvent.click(screen.getByRole("radio", { name: texts.form.labelRunning }));
  expect(selectExercise()).toHaveValue("");
  expect(
    within(selectExercise()).queryByRole("option", { name: "ベンチ" }),
  ).not.toBeInTheDocument();
  expect(
    within(selectExercise()).getByRole("option", { name: "ジョグ" }),
  ).toBeInTheDocument();
});
it("保存に失敗した記録の入力を残す", () => {
  const ex = addWorkoutExercise({ name: "ジョグ", label: "running" });
  render(<WorkoutTrackerPage />);
  fireEvent.click(screen.getByRole("radio", { name: texts.form.labelRunning }));
  fireEvent.change(selectExercise(), { target: { value: ex.id } });
  const calories = screen.getByPlaceholderText(texts.form.caloriesPlaceholder);
  fireEvent.change(calories, { target: { value: "300" } });
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });
  fireEvent.click(screen.getByRole("button", { name: "追加" }));
  expect(calories).toHaveValue(300);
  expect(screen.getByRole("alert")).toBeInTheDocument();
  expect(getAllWorkoutRecords()).toEqual([]);
});
it("記録を確認なしで削除し、元に戻すと表示と保存データが戻る", () => {
  const confirm = jest.spyOn(window, "confirm");
  const record = createExerciseRecord();
  saveWorkoutRecordHistory({ [record.date]: [record] });
  render(<WorkoutTrackerPage />);

  fireEvent.click(
    screen.getByRole("button", { name: texts.historyItem.deleteAriaLabel }),
  );

  expect(confirm).not.toHaveBeenCalled();
  expect(screen.getByText(texts.historyList.empty)).toBeInTheDocument();
  expect(getAllWorkoutRecords()).toEqual([]);

  act(() => {
    getUndoOffer()?.undo();
  });

  expect(history(/ベンチプレス/)).toBeInTheDocument();
  expect(getAllWorkoutRecords()).toEqual([record]);
});
it("種目IDのない旧記録も表示する", () => {
  saveWorkoutRecordHistory({
    "2026-10-07": [
      {
        id: "legacy",
        label: "running",
        date: "2026-10-07",
        exerciseName: "昔のラン",
        caloriesBurned: 200,
        createdAt: "2026-10-07T00:00:00Z",
        updatedAt: "2026-10-07T00:00:00Z",
      },
    ],
  });
  render(<WorkoutTrackerPage />);
  expect(screen.getByText(/昔のラン/)).toBeInTheDocument();
});

it("同期ダウンロード後は開いている画面の候補と記録を更新する", async () => {
  render(<WorkoutTrackerPage />);
  const { saveSyncDataToLocal } =
    await import("@/features/sync/sync/localData");
  act(() =>
    saveSyncDataToLocal({
      workoutExercises: [
        {
          id: "remote-ex",
          name: "同期した種目",
          label: "strength",
          createdAt: "2026-10-08T00:00:00Z",
          updatedAt: "2026-10-08T00:00:00Z",
        },
      ],
      workoutRecordHistory: {
        "2026-10-08": [
          {
            id: "remote-record",
            date: "2026-10-08",
            exerciseName: "APIの記録",
            exerciseId: "remote-ex",
            label: "strength",
            weightKg: 40,
            reps: 5,
            createdAt: "2026-10-08T00:00:00Z",
            updatedAt: "2026-10-08T00:00:00Z",
          },
        ],
      },
    }),
  );
  expect(
    within(selectExercise()).getByRole("option", { name: "同期した種目" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/APIの記録/)).toBeInTheDocument();
});

it("初期種目を選んで記録できる", () => {
  render(<WorkoutTrackerPage />);
  fireEvent.change(selectExercise(), {
    target: { value: "workout-default-strength-bench-press" },
  });
  fireEvent.change(screen.getByPlaceholderText(texts.form.weightPlaceholder), {
    target: { value: "60" },
  });
  fireEvent.change(screen.getByPlaceholderText(texts.form.repsPlaceholder), {
    target: { value: "10" },
  });
  fireEvent.click(screen.getByRole("button", { name: "追加" }));
  expect(getAllWorkoutRecords()[0].exerciseName).toBe("ベンチプレス");
  expect(getWorkoutExercises()).toEqual([]);
});
