import { toJstDateKey } from "@/lib/storage/core";
import { type WeatherData } from "../api";
import { getWeatherAge } from "./age";
import {
  LOCATION_DIFF_THRESHOLD,
  WEATHER_CACHE_KEY,
  WEATHER_PREFERRED_LOCATION_KEY,
} from "./constants";
import { dropPastDays } from "./dropPastDays";
import { type CachedWeatherData, type StoredForecast } from "./types";
import { WEATHER_CONSOLE_MESSAGES } from "../texts";

type PreferredWeatherLocation = {
  latitude: number;
  longitude: number;
};

export const cacheWeatherData = (
  data: WeatherData,
  latitude: number,
  longitude: number,
): void => {
  try {
    const cacheData: CachedWeatherData = {
      ...data,
      latitude,
      longitude,
      timestamp: Date.now(),
    };
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(cacheData));
  } catch (error) {
    console.warn(WEATHER_CONSOLE_MESSAGES.cacheSaveFailed, error);
  }
};

/** 値が欠けていると差が NaN になるので、「以内」で比べて偽にする */
const isNear = (saved: number, target: number): boolean =>
  Math.abs(saved - target) <= LOCATION_DIFF_THRESHOLD;

/**
 * 指定した場所の保存した予報を返す。
 * 座標は保存したときの物（近い場所の予報も返すため、指定した座標と少し違うことがある）。
 */
export const getCachedWeatherData = (
  latitude: number,
  longitude: number,
): StoredForecast | null => {
  try {
    const cached = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!cached) return null;

    const data: CachedWeatherData = JSON.parse(cached);
    const now = Date.now();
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
  } catch (error) {
    console.warn(WEATHER_CONSOLE_MESSAGES.cacheLoadFailed, error);
    return null;
  }
};

/**
 * 保存した予報の地名だけを替える。
 * 別の予報に替わっている、または消えているときは何もしない（消した予報を書き戻さないため）。
 */
export const updateCachedWeatherLocation = (
  weatherData: WeatherData,
  latitude: number,
  longitude: number,
  location: string,
): void => {
  try {
    const cached = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!cached) return;

    const data: CachedWeatherData = JSON.parse(cached);
    if (
      data.lastUpdated !== weatherData.lastUpdated ||
      data.latitude !== latitude ||
      data.longitude !== longitude
    ) {
      return;
    }
    localStorage.setItem(
      WEATHER_CACHE_KEY,
      JSON.stringify({ ...data, location }),
    );
  } catch (error) {
    console.warn(WEATHER_CONSOLE_MESSAGES.cacheSaveFailed, error);
  }
};

export const clearWeatherCache = (): void => {
  try {
    localStorage.removeItem(WEATHER_CACHE_KEY);
  } catch (error) {
    console.warn(WEATHER_CONSOLE_MESSAGES.cacheClearFailed, error);
  }
};

export const savePreferredWeatherLocation = (
  latitude: number,
  longitude: number,
): void => {
  try {
    const preferredLocation: PreferredWeatherLocation = { latitude, longitude };
    localStorage.setItem(
      WEATHER_PREFERRED_LOCATION_KEY,
      JSON.stringify(preferredLocation),
    );
  } catch (error) {
    console.warn(WEATHER_CONSOLE_MESSAGES.preferredLocationSaveFailed, error);
  }
};

export const getPreferredWeatherLocation =
  (): PreferredWeatherLocation | null => {
    try {
      const stored = localStorage.getItem(WEATHER_PREFERRED_LOCATION_KEY);
      if (!stored) return null;

      const parsed = JSON.parse(stored) as Partial<PreferredWeatherLocation>;
      if (
        typeof parsed.latitude !== "number" ||
        typeof parsed.longitude !== "number"
      ) {
        localStorage.removeItem(WEATHER_PREFERRED_LOCATION_KEY);
        return null;
      }

      return {
        latitude: parsed.latitude,
        longitude: parsed.longitude,
      };
    } catch (error) {
      console.warn(WEATHER_CONSOLE_MESSAGES.preferredLocationLoadFailed, error);
      return null;
    }
  };

export const clearPreferredWeatherLocation = (): void => {
  try {
    localStorage.removeItem(WEATHER_PREFERRED_LOCATION_KEY);
  } catch (error) {
    console.warn(WEATHER_CONSOLE_MESSAGES.preferredLocationClearFailed, error);
  }
};
