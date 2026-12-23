export {
  cacheWeatherData,
  clearPreferredWeatherLocation,
  clearWeatherCache,
  getPreferredWeatherLocation,
  getCachedWeatherData,
  savePreferredWeatherLocation,
  updateCachedWeatherLocation,
} from "./core";
export {
  LOCATION_DIFF_THRESHOLD,
  WEATHER_CACHE_DURATION,
  WEATHER_CACHE_KEY,
  WEATHER_PREFERRED_LOCATION_KEY,
} from "./constants";
export type { CachedWeatherData, StoredForecast } from "./types";
