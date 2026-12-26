import { isOneOf } from "../../validation/enumField";
import { invalidQuery } from "../../validation/queryError";
import { WORKOUT_LABELS, type WorkoutLabel } from "./workoutTypes";

export const parseWorkoutLabelQuery = (
  value: string | undefined,
): WorkoutLabel | undefined => {
  if (value === undefined) return undefined;
  if (!isOneOf(WORKOUT_LABELS, value))
    throw invalidQuery("label は strength または running を指定してください");
  return value;
};
export const parseExerciseIdQuery = (
  value: string | undefined,
): string | undefined => {
  if (value === undefined) return undefined;
  const id = value.trim();
  if (!id || id.length > 200)
    throw invalidQuery("exerciseId は1〜200文字で指定してください");
  return id;
};
