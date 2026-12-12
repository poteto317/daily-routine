import type { Routine } from "@/types/routine";

/** 通知予約が読む予定の形。features の NotificationSchedule と同じフィールド */
export type RoutineNotificationSchedule = {
  id: string;
  title: string;
  body: string;
  time: string;
  minutesAfter: number;
  dayOfWeek?: number;
  isHoliday?: boolean;
};

/** ルーティン通知の予約が受け取る操作 */
export type RoutineNotificationDeps = {
  hasNotificationPermission: () => boolean;
  getRoutines: () => Routine[];
  createNotificationSchedules: (
    routines: Routine[],
  ) => RoutineNotificationSchedule[];
  scheduleNotifications: (
    schedules: RoutineNotificationSchedule[],
  ) => Promise<boolean>;
};
