import { toJstDateKey } from "@/lib/storage/core";
import { type WeatherData } from "../api";
import { getWeatherAge } from "./age";
import { LOCATION_DIFF_THRESHOLD } from "./constants";
import { dropPastDays } from "./dropPastDays";
import { type CachedWeatherData, type StoredForecast } from "./types";

/** 値が欠けていると差が NaN になるので、「以内」で比べて偽にする */
const isNear = (saved: number, target: number): boolean =>
  Math.abs(saved - target) <= LOCATION_DIFF_THRESHOLD;

export const resolveCachedForecast = (
  data: CachedWeatherData,
  latitude: number,
  longitude: number,
  now: number,
): StoredForecast | null => {
  const age = getWeatherAge(data.timestamp, now);
  if (
    age === "expired" ||
    !Array.isArray(data.forecasts) ||
    data.forecasts.length === 0 ||
    !isNear(data.latitude, latitude) ||
    !isNear(data.longitude, longitude)
  ) {
    return null;
  }

  const stored: WeatherData = {
    location: data.location,
    lastUpdated: data.lastUpdated,
    forecasts: data.forecasts,
    hourly: data.hourly,
  };
  // 先頭の日を「今日の天気」として表示するので、日付をまたいだら前の日を除く
  const today = toJstDateKey(new Date(now));
  const isSavedToday = toJstDateKey(new Date(data.timestamp)) === today;
  const weatherData = isSavedToday ? stored : dropPastDays(stored, today);
  if (!weatherData) return null;

  return {
    weatherData,
    latitude: data.latitude,
    longitude: data.longitude,
    isStale: age === "stale",
  };
};
