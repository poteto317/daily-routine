import { getTodayString, toJstDateKey } from "@/lib/storage/core";
import type { HourlyWeatherForecast } from "@/types/routine";

export const resolveSelectedForecastDate = (
  dates: string[],
  selectedDate: string | null,
  today: string = getTodayString(),
): string | null => {
  if (selectedDate && dates.includes(selectedDate)) {
    return selectedDate;
  }

  return dates.includes(today) ? today : (dates[0] ?? null);
};

const MAX_HOURLY_FORECASTS = 24;

export const getHourlyForecastsForDate = (
  hourly: HourlyWeatherForecast[] | undefined,
  selectedDate: string | null,
  now: Date = new Date(),
): HourlyWeatherForecast[] => {
  if (!hourly || !selectedDate) return [];
  // 今日だけは日付をまたいで現在時刻以降の予報を表示する。
  const today = selectedDate === toJstDateKey(now);
  return hourly
    .filter((entry) => {
      const time = new Date(entry.time);
      return today ? time >= now : toJstDateKey(time) === selectedDate;
    })
    .slice(0, MAX_HOURLY_FORECASTS);
};
