import type { WorkoutExercise, WorkoutLabel } from "@/types/routine";

/** 固定の日時。同期の「ローカルの更新時刻」を進めないために使う */
const DEFAULT_TIMESTAMP = "1970-01-01T00:00:00.000Z";

// ID の末尾は保存データのキーになるため、変更も再利用もしない。
// Agent API（firebase-functions）は接頭辞 workout-default- で初期種目を判定する。
const STRENGTH = [
  ["bench-press", "ベンチプレス"],
  ["squat", "スクワット"],
  ["deadlift", "デッドリフト"],
  ["shoulder-press", "ショルダープレス"],
  ["chest-press", "チェストプレスマシン"],
  ["pec-fly", "ペックフライマシン"],
  ["lat-pulldown", "ラットプルダウン"],
  ["seated-row", "シーテッドロー"],
  ["leg-press", "レッグプレス"],
  ["leg-extension", "レッグエクステンション"],
  ["leg-curl", "レッグカール"],
  ["abdominal-crunch", "アブドミナルクランチマシン"],
  ["dumbbell-curl", "ダンベルカール"],
  ["triceps-pushdown", "トライセプスプレスダウン"],
  ["side-raise", "サイドレイズ"],
  ["chin-up", "懸垂"],
] as const;

const RUNNING = [
  ["running", "ランニング"],
  ["jogging", "ジョギング"],
  ["walking", "ウォーキング"],
  ["treadmill", "トレッドミル"],
  ["exercise-bike", "エアロバイク"],
  ["elliptical", "クロストレーナー"],
  ["rowing", "ローイングマシン"],
  ["stair-climber", "ステアクライマー"],
] as const;

const define = (
  label: WorkoutLabel,
  entries: readonly (readonly [string, string])[],
): WorkoutExercise[] =>
  entries.map(([key, name]) => ({
    id: `workout-default-${label}-${key}`,
    name,
    label,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  }));

export const DEFAULT_WORKOUT_EXERCISES: readonly WorkoutExercise[] = [
  ...define("strength", STRENGTH),
  ...define("running", RUNNING),
];
