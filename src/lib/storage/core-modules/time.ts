import { toJstTime } from "./jstDateTime";

/** 今の時刻（JST）。日付キーと同じ基準で求める */
export const getCurrentTime = (): string => toJstTime(new Date());

export const timeToMinutes = (time: string): number => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

export const minutesToTime = (minutes: number): string => {
  const hours = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
};
