import { setCurrentUserId } from "@/lib/storage/core";
import { DEFAULT_WORKOUT_EXERCISES } from "../defaultWorkoutExercises";
import {
  addWorkoutExercise,
  deleteWorkoutExercise,
  getWorkoutExercises,
  listWorkoutExercises,
  renameWorkoutExercise,
  saveWorkoutExercises,
} from "../storageExercises";
import {
  mergeDefaultWorkoutExercises,
  removeFromStoredExercises,
  renameInStoredExercises,
} from "../workoutExerciseOverlay";

const BENCH = "workout-default-strength-bench-press";
const SQUAT = "workout-default-strength-squat";

afterEach(() => {
  jest.restoreAllMocks();
  setCurrentUserId(null);
  localStorage.clear();
});

const names = () => listWorkoutExercises().map((ex) => ex.name);
const custom = (name: string) => ({
  id: "mine",
  name,
  label: "strength" as const,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
});

it("保存が無くても初期種目を出し、読み込みでは書き込まない", () => {
  const setItem = jest.spyOn(Storage.prototype, "setItem");

  expect(listWorkoutExercises()).toEqual(DEFAULT_WORKOUT_EXERCISES);
  expect(names()).toEqual(
    expect.arrayContaining(["ベンチプレス", "ランニング"]),
  );
  expect(setItem).not.toHaveBeenCalled();
});

it("初期種目の ID は重複しない", () => {
  const ids = DEFAULT_WORKOUT_EXERCISES.map((ex) => ex.id);

  expect(new Set(ids).size).toBe(ids.length);
  // Agent API はこの接頭辞で初期種目の削除を判定する。
  expect(ids.every((id) => id.startsWith("workout-default-"))).toBe(true);
});

it("初期種目の改名は差分だけを保存し、定義順の位置に残る", () => {
  renameWorkoutExercise(BENCH, "胸の日");

  expect(getWorkoutExercises()).toHaveLength(1);
  expect(listWorkoutExercises()[0]).toMatchObject({
    id: BENCH,
    name: "胸の日",
  });
  expect(names()).not.toContain("ベンチプレス");
});

it("削除した初期種目は出ず、同じ名前で追加し直せる", () => {
  deleteWorkoutExercise(SQUAT);

  expect(names()).not.toContain("スクワット");
  expect(getWorkoutExercises()).toEqual([
    expect.objectContaining({ id: SQUAT, deleted: true }),
  ]);
  addWorkoutExercise({ name: "スクワット", label: "strength" });
  expect(names().filter((name) => name === "スクワット")).toHaveLength(1);
});

it("削除済みの種目は改名も削除もできない", () => {
  deleteWorkoutExercise(SQUAT);

  expect(() => renameWorkoutExercise(SQUAT, "x")).toThrow();
  expect(() => deleteWorkoutExercise(SQUAT)).toThrow();
});

it("利用者の同名の種目があれば初期種目を重ねない", () => {
  saveWorkoutExercises([custom("スクワット")]);

  expect(
    listWorkoutExercises().filter((ex) => ex.name === "スクワット"),
  ).toEqual([custom("スクワット")]);
});

it.each([
  ["削除", () => deleteWorkoutExercise("mine")],
  ["改名", () => renameWorkoutExercise("mine", "別名")],
])("隠していた初期種目は%sのあとも戻らない", (_label, act) => {
  saveWorkoutExercises([custom("スクワット")]);

  act();

  expect(names()).not.toContain("スクワット");
});

it("改名した初期種目の元の名前は、追加して消しても改名後に影響しない", () => {
  renameWorkoutExercise(BENCH, "胸の日");
  const added = addWorkoutExercise({ name: "ベンチプレス", label: "strength" });
  deleteWorkoutExercise(added.id);

  expect(names()).toContain("胸の日");
  expect(names()).not.toContain("ベンチプレス");
});

it("初期種目と同じ名前の追加と、その名前への改名を拒否する", () => {
  const added = addWorkoutExercise({ name: "胸の日", label: "strength" });

  expect(() =>
    addWorkoutExercise({ name: "ベンチプレス", label: "strength" }),
  ).toThrow();
  expect(() => renameWorkoutExercise(added.id, "ベンチプレス")).toThrow();
});

it("改名と削除の変換は、渡した保存データを変えない", () => {
  const target = Object.freeze(custom("スクワット"));
  const stored = Object.freeze([target]);

  const removed = removeFromStoredExercises(stored, target, "now");
  const renamed = renameInStoredExercises(
    stored,
    target,
    { ...target, name: "別名" },
    "now",
  );

  expect(stored).toEqual([custom("スクワット")]);
  expect(removed).toEqual([
    expect.objectContaining({ id: SQUAT, deleted: true, updatedAt: "now" }),
  ]);
  expect(mergeDefaultWorkoutExercises(renamed).map((ex) => ex.name)).toEqual(
    expect.not.arrayContaining(["スクワット"]),
  );
});
