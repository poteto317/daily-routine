import { WEATHER_CACHE_DURATION, WEATHER_STALE_LIMIT } from "./constants";

/**
 * 保存した予報の古さ。
 * fresh はそのまま使える、stale は表示しながら取り直す、expired は使わない。
 * 未来の時刻は端末の時計が変わった印で、いつの予報か分からないので使わない。
 */
export type WeatherAge = "fresh" | "stale" | "expired";

export const getWeatherAge = (timestamp: unknown, now: number): WeatherAge => {
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
    return "expired";
  }
  const elapsed = now - timestamp;
  if (elapsed < 0 || elapsed > WEATHER_STALE_LIMIT) return "expired";
  return elapsed > WEATHER_CACHE_DURATION ? "stale" : "fresh";
};
