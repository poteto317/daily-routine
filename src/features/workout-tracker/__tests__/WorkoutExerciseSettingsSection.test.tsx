import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { saveSyncDataToLocal } from "@/features/sync/sync/localData";
import { WorkoutExerciseSettingsSection } from "../page/components/WorkoutExerciseSettingsSection";
import { getWorkoutExercises, listWorkoutExercises } from "../storage";
import texts from "../locales/ja.json";

beforeEach(() => {
  localStorage.clear();
  clearUndoOffer();
});
afterEach(() => {
  localStorage.clear();
  jest.restoreAllMocks();
});

const names = () => listWorkoutExercises().map((ex) => ex.name);
const row = (name: string) =>
  within(
    screen
      .getByLabelText(`マシン（種目名）を変更：${name}`)
      .closest("li") as HTMLElement,
  );

it("種目を追加・改名・削除できる", () => {
  render(<WorkoutExerciseSettingsSection />);

  fireEvent.change(screen.getByLabelText("新しいマシン（種目名）"), {
    target: { value: "腹筋ローラー" },
  });
  fireEvent.click(screen.getByRole("button", { name: "種目を追加" }));
  expect(names()).toContain("腹筋ローラー");

  fireEvent.change(
    screen.getByLabelText("マシン（種目名）を変更：腹筋ローラー"),
    {
      target: { value: "アブローラー" },
    },
  );
  fireEvent.click(
    row("腹筋ローラー").getByRole("button", { name: "名前を保存" }),
  );
  expect(names()).toContain("アブローラー");

  fireEvent.click(
    row("アブローラー").getByRole("button", { name: "種目を削除" }),
  );
  expect(names()).not.toContain("アブローラー");
});

it("種別を切り替えると、その種別の種目を出す", () => {
  render(<WorkoutExerciseSettingsSection />);

  fireEvent.click(screen.getByRole("radio", { name: texts.form.labelRunning }));

  expect(
    screen.getByLabelText("マシン（種目名）を変更：ランニング"),
  ).toBeInTheDocument();
  expect(
    screen.queryByLabelText("マシン（種目名）を変更：ベンチプレス"),
  ).not.toBeInTheDocument();
});

it("取り込みのあとは一覧を読み直す", () => {
  render(<WorkoutExerciseSettingsSection />);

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
    }),
  );

  expect(
    screen.getByLabelText("マシン（種目名）を変更：同期した種目"),
  ).toBeInTheDocument();
});

const deleteSquat = () =>
  fireEvent.click(
    row("スクワット").getByRole("button", { name: "種目を削除" }),
  );

it("一度も保存していない初期種目を確認なしで削除し、元に戻すと表示と保存データが戻る", () => {
  const confirm = jest.spyOn(window, "confirm");
  render(<WorkoutExerciseSettingsSection />);
  const before = names();

  deleteSquat();

  expect(confirm).not.toHaveBeenCalled();
  expect(names()).not.toContain("スクワット");
  expect(
    screen.queryByLabelText("マシン（種目名）を変更：スクワット"),
  ).not.toBeInTheDocument();
  expect(getUndoOffer()?.message).toBe(
    texts.exercises.deletedTemplate.replace("{name}", "スクワット"),
  );

  act(() => {
    getUndoOffer()?.undo();
  });

  expect(names()).toEqual(before);
  expect(getWorkoutExercises()).toEqual([]);
  expect(
    screen.getByLabelText("マシン（種目名）を変更：スクワット"),
  ).toBeInTheDocument();
});

it("削除の保存に失敗したらエラーを出し、元に戻す提案は出さない", () => {
  render(<WorkoutExerciseSettingsSection />);
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });

  deleteSquat();

  expect(screen.getByRole("alert")).toHaveTextContent(
    texts.exercises.saveFailed,
  );
  expect(names()).toContain("スクワット");
  expect(getUndoOffer()).toBeNull();
});
