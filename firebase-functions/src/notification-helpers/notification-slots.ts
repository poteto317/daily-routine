import { type Routine } from "../types";
import { calculateNotificationTime } from "./notification-time";

/** 時・分をゼロ埋め HH:MM にする（保存とクエリで共有） */
export const formatNotificationSlot = (
  hour: number,
  minute: number,
): string =>
  `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

/**
 * 全 routine の算出時刻スロットを一意集合で返す。
 * 曜日・祝日は shouldNotifyRoutine、時刻一致は isNotificationTimeNow が決める。
 */
export const buildNotificationSlots = (routines: Routine[]): string[] => {
  const slots = new Set<string>();
  for (const routine of routines) {
    const { hour, minute } = calculateNotificationTime(routine);
    slots.add(formatNotificationSlot(hour, minute));
  }
  return [...slots].sort();
};
