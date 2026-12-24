import type { AppSettings } from "@/types/routine";

export const createBaseSettings = (): AppSettings => ({
  defaultDurationMinutes: 30,
  defaultNotificationMinutes: 0,
  theme: "auto",
  swipeAction: "delete",
  pomodoroFocusMinutes: 25,
  pomodoroBreakMinutes: 5,
});
