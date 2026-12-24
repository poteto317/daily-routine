import {
  matchWorkoutExercises,
  resolveWorkoutPhotoView,
} from "../photo/workoutPhotoMatches";

const exercise = (id: string, name: string) => ({
  id,
  name,
  label: "strength" as const,
  createdAt: "",
  updatedAt: "",
});
const a = exercise("a", "腕");
const b = exercise("b", "脚");

it("削除済みの候補を除き応答順と重複を保ち、同じ ID では一覧の最初の種目を使う", () => {
  const exercises = [a, b, exercise("a", "同じID")];
  const exerciseIds = ["b", "deleted", "a", "b"];
  expect(matchWorkoutExercises(exercises, exerciseIds)).toEqual([b, a, b]);
  expect(
    resolveWorkoutPhotoView(exercises, { type: "candidates", exerciseIds }),
  ).toEqual({ selected: undefined, candidates: [b, a, b], isEmpty: false });
});

it("現在の一覧で見つからない選択・候補だけを空とする", () => {
  expect(
    resolveWorkoutPhotoView([a], { type: "selected", exerciseId: "b" }).isEmpty,
  ).toBe(true);
  expect(
    resolveWorkoutPhotoView([a], { type: "candidates", exerciseIds: ["b"] })
      .isEmpty,
  ).toBe(true);
  expect(resolveWorkoutPhotoView([a], { type: "idle" }).isEmpty).toBe(false);
  expect(
    resolveWorkoutPhotoView([a], { type: "selected", exerciseId: "a" })
      .selected,
  ).toBe(a);
});
