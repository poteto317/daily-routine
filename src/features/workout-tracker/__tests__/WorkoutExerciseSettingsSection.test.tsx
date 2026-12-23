import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { saveSyncDataToLocal } from "@/features/sync/sync/localData";
import { WorkoutExerciseSettingsSection } from "../page/components/WorkoutExerciseSettingsSection";
import { listWorkoutExercises } from "../storage";
import texts from "../locales/ja.json";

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
  jest.spyOn(window, "confirm").mockReturnValue(true);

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

it("削除の確認をキャンセルすると種目が残る", () => {
  render(<WorkoutExerciseSettingsSection />);
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);

  fireEvent.click(
    row("スクワット").getByRole("button", { name: "種目を削除" }),
  );

  expect(confirm).toHaveBeenCalledWith(
    texts.exercises.confirmDelete.replace("{name}", "スクワット"),
  );
  expect(names()).toContain("スクワット");
});
