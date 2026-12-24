import type { WeeklyLogEntry } from "@/types/routine";

export const entry = (
  weekStart: string,
  overrides: Partial<WeeklyLogEntry> = {},
): WeeklyLogEntry => ({
  id: `w-${weekStart}`,
  weekStart,
  content: `${weekStart} の内容`,
  createdAt: "2026-11-06T12:00:00.000Z",
  updatedAt: "2026-11-06T12:00:00.000Z",
  ...overrides,
});
