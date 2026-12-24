import type { RoutineNotificationDeps } from "@/hooks/routineNotificationDeps";

export const createNotificationDeps = (): RoutineNotificationDeps => ({
  hasNotificationPermission: jest.fn(),
  getRoutines: jest.fn(),
  createNotificationSchedules: jest.fn(),
  scheduleNotifications: jest.fn(),
});
