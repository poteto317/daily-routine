import type { WorkoutExercise } from "@/types/routine";
import { DEFAULT_WORKOUT_EXERCISES } from "./defaultWorkoutExercises";

const DEFAULT_IDS = new Set(DEFAULT_WORKOUT_EXERCISES.map(({ id }) => id));

const toNameKey = ({ label, name }: WorkoutExercise) => `${label}:${name}`;

/** 初期種目に、保存された改名・削除を反映する */
const applyStoredChanges = (
  stored: readonly WorkoutExercise[],
): WorkoutExercise[] => {
  const storedById = new Map(stored.map((ex) => [ex.id, ex]));
  return DEFAULT_WORKOUT_EXERCISES.map((ex) => storedById.get(ex.id) ?? ex);
};

/** 利用者が追加した種目と初期種目を重ねた、選択肢に出す一覧 */
export const mergeDefaultWorkoutExercises = (
  stored: readonly WorkoutExercise[],
): WorkoutExercise[] => {
  const custom = stored.filter((ex) => !DEFAULT_IDS.has(ex.id) && !ex.deleted);
  const taken = new Set(custom.map(toNameKey));
  const defaults = applyStoredChanges(stored).filter(
    (ex) => !ex.deleted && !taken.has(toNameKey(ex)),
  );
  return [...custom, ...defaults];
};

const upsert = (
  stored: readonly WorkoutExercise[],
  exercise: WorkoutExercise,
): WorkoutExercise[] =>
  stored.some((ex) => ex.id === exercise.id)
    ? stored.map((ex) => (ex.id === exercise.id ? exercise : ex))
    : [...stored, exercise];

const markDeleted = (
  stored: readonly WorkoutExercise[],
  exercise: WorkoutExercise,
  now: string,
): WorkoutExercise[] =>
  upsert(stored, { ...exercise, deleted: true, updatedAt: now });

/** 同名の種目に隠れている初期種目を削除扱いにし、消した名前が戻らないようにする */
const deleteShadowedDefaults = (
  stored: readonly WorkoutExercise[],
  target: WorkoutExercise,
  now: string,
): WorkoutExercise[] =>
  applyStoredChanges(stored)
    .filter(
      (ex) =>
        ex.id !== target.id &&
        !ex.deleted &&
        toNameKey(ex) === toNameKey(target),
    )
    .reduce<WorkoutExercise[]>(
      (result, ex) => markDeleted(result, ex, now),
      [...stored],
    );

/** 改名後の保存データを作る。previous は改名前の種目 */
export const renameInStoredExercises = (
  stored: readonly WorkoutExercise[],
  previous: WorkoutExercise,
  renamed: WorkoutExercise,
  now: string,
): WorkoutExercise[] =>
  upsert(deleteShadowedDefaults(stored, previous, now), renamed);

/** 削除後の保存データを作る。初期種目は印を残し、それ以外は取り除く */
export const removeFromStoredExercises = (
  stored: readonly WorkoutExercise[],
  target: WorkoutExercise,
  now: string,
): WorkoutExercise[] => {
  const next = deleteShadowedDefaults(stored, target, now);
  return DEFAULT_IDS.has(target.id)
    ? markDeleted(next, target, now)
    : next.filter((ex) => ex.id !== target.id);
};
