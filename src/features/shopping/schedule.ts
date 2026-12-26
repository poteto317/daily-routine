import { addDaysToDateKey, toUtcDate } from "@/lib/dateKeyWeek";

export type Schedule = {
  days: number;
  due: string;
  automatic: boolean;
  deferred: boolean;
};

export const MAX_DAYS = 3650;

export function daysBetween(start: string, end: string): number {
  return (toUtcDate(end).getTime() - toUtcDate(start).getTime()) / 86_400_000;
}

export function isSuggested(schedule: Schedule, today: string): boolean {
  const lead = schedule.deferred
    ? 0
    : Math.min(3, Math.floor(schedule.days / 7));
  return daysBetween(today, schedule.due) <= lead;
}

export function defer(schedule: Schedule, today: string): Schedule {
  const delay = Math.ceil(schedule.days / 5);
  const base = schedule.due > today ? schedule.due : today;
  return {
    ...schedule,
    days: schedule.automatic
      ? Math.min(MAX_DAYS, schedule.days + delay)
      : schedule.days,
    due: addDaysToDateKey(base, delay),
    deferred: true,
  };
}

export function afterPurchase(
  schedule: Schedule,
  date: string,
  previousDate?: string,
): Schedule {
  let { days } = schedule;
  if (schedule.automatic && previousDate && date > previousDate) {
    const delta = daysBetween(previousDate, date) - days;
    // 実績との差を半分反映する。一度のまとめ買いなどによる変動を抑える。
    const step = Math.min(Math.ceil(Math.abs(delta) / 2), Math.ceil(days / 4));
    days = Math.max(1, Math.min(MAX_DAYS, days + Math.sign(delta) * step));
  }
  return {
    ...schedule,
    days,
    due: addDaysToDateKey(date, days),
    deferred: false,
  };
}
