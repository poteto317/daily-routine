import { UnreadablePhotoError } from "@/lib/photo/unreadablePhotoError";

export type WorkoutPhotoError =
  "limit" | "unavailable" | "unreadable" | "appCheck" | "failed";

/** 画像の処理と callable の失敗を、画面に出す失敗の種類にする */
export const toWorkoutPhotoError = (error: unknown): WorkoutPhotoError => {
  if (error instanceof UnreadablePhotoError) return "unreadable";
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "functions/resource-exhausted") return "limit";
  if (
    code === "functions/unauthenticated" ||
    code === "functions/permission-denied"
  ) {
    return "unavailable";
  }
  return "failed";
};
