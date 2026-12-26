import { FIXED_HOLIDAYS, HAPPY_MONDAYS } from "./constants";
import { getNthMonday, getShuubunDate, getShunbunDate } from "./calculators";

export const isHoliday = (date: Date): boolean => {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const dayOfWeek = date.getDay();

  const monthDay = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (FIXED_HOLIDAYS[monthDay]) return true;

  if (month === 3 && day === getShunbunDate(year)) return true;

  if (month === 9 && day === getShuubunDate(year)) return true;

  for (const happyMonday of HAPPY_MONDAYS) {
    if (month === happyMonday.month && dayOfWeek === 1) {
      const nthMonday = getNthMonday(year, month, happyMonday.week);
      if (day === nthMonday) return true;
    }
  }

  if (dayOfWeek === 1) {
    const yesterday = new Date(date);
    yesterday.setDate(yesterday.getDate() - 1);
    if (yesterday.getDay() === 0 && isHoliday(yesterday)) return true;
  }

  return false;
};
