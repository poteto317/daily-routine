import type { WorkoutRecord } from "@/types/routine";

export const createExerciseRecord = (): WorkoutRecord => ({
  ...createLegacyRecord(),
  exerciseId: "ベンチプレス",
});

export const createLegacyRecord = (): WorkoutRecord => ({
  id: "1",
  date: "2026-03-01",
  label: "strength",
  exerciseName: "ベンチプレス",
  weightKg: 60,
  reps: 10,
  createdAt: "2026-03-01T00:00:00.000Z",
  updatedAt: "2026-03-01T00:00:00.000Z",
});

export const createFormValues = () => ({
  label: "strength" as const,
  date: "2026-03-01",
  exerciseName: "ベンチプレス",
  exerciseId: "ベンチプレス",
  weightKg: "60",
  reps: "10",
  sets: "",
  caloriesBurned: "",
});
