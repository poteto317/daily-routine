import { type WeatherData } from "../api";

/**
 * today（YYYY-MM-DD）より前の日の予報を除く。残る日が無ければ null。
 * 時間別の時刻は時刻帯の無い文字列なので、Date に変換せず日付の部分だけを比べる。
 */
export const dropPastDays = (
  data: WeatherData,
  today: string,
): WeatherData | null => {
  const forecasts = data.forecasts.filter(({ date }) => date >= today);
  if (forecasts.length === 0) return null;
  return {
    ...data,
    forecasts,
    hourly: data.hourly?.filter(({ time }) => time.slice(0, 10) >= today),
  };
};
