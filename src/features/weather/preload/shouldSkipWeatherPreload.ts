import { LOCATION_DIFF_THRESHOLD, WEATHER_CACHE_KEY } from "../cache/constants";
import { getWeatherAge } from "../cache/age";

type RawWeatherCache = {
  latitude?: unknown;
  longitude?: unknown;
  timestamp?: unknown;
  hourly?: unknown;
};

export const readRawWeatherCache = (): RawWeatherCache | null => {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as RawWeatherCache;
  } catch {
    return null;
  }
};

export const shouldSkipWeatherPreload = (
  cache: RawWeatherCache | null,
  latitude: number,
  longitude: number,
  now: number,
): boolean => {
  if (!cache) return false;

  const { timestamp, latitude: cacheLat, longitude: cacheLon, hourly } = cache;
  if (getWeatherAge(timestamp, now) !== "fresh") return false;
  if (typeof cacheLat !== "number" || typeof cacheLon !== "number") {
    return false;
  }
  if (
    Math.abs(cacheLat - latitude) > LOCATION_DIFF_THRESHOLD ||
    Math.abs(cacheLon - longitude) > LOCATION_DIFF_THRESHOLD
  ) {
    return false;
  }
  return Array.isArray(hourly) && hourly.length > 0;
};
