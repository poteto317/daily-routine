export const WEATHER_CACHE_KEY = "weather_cache";
export const WEATHER_PREFERRED_LOCATION_KEY = "weather_preferred_location";
/** これ以内の予報は取り直さない */
export const WEATHER_CACHE_DURATION = 30 * 60 * 1000;
/** これ以内の予報は、取り直している間の表示に使う */
export const WEATHER_STALE_LIMIT = 12 * 60 * 60 * 1000;
export const LOCATION_DIFF_THRESHOLD = 0.5;
