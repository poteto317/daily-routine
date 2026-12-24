import { resolveCachedForecast } from "./resolveCachedForecast";
import { WEATHER_CACHE_KEY } from "./constants";
import type { WeatherData } from "../api";
import { type CachedWeatherData, type StoredForecast } from "./types";
import { WEATHER_CONSOLE_MESSAGES } from "../texts";

export {
  savePreferredWeatherLocation,
  getPreferredWeatherLocation,
  clearPreferredWeatherLocation,
} from "./preferredLocation";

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
    return resolveCachedForecast(data, latitude, longitude, Date.now());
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
