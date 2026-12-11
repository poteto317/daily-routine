import { WEATHER_CACHE_DURATION } from "../cache/constants";

export const WEATHER_LOCATION_NAME_CACHE_KEY = "weather_location_name_cache";

export type LocationNameCacheEntry = {
  key: string;
  name: string;
  timestamp: number;
};

export const locationNameCacheKey = (
  latitude: number,
  longitude: number,
): string => `${latitude.toFixed(2)},${longitude.toFixed(2)}`;

export const isFreshLocationNameEntry = (
  entry: LocationNameCacheEntry,
  expectedKey: string,
  now: number,
): boolean => {
  if (entry.key !== expectedKey) return false;
  if (typeof entry.name !== "string" || entry.name.length === 0) return false;
  if (typeof entry.timestamp !== "number" || !Number.isFinite(entry.timestamp)) {
    return false;
  }
  return now - entry.timestamp <= WEATHER_CACHE_DURATION;
};

export const readCachedLocationName = (
  latitude: number,
  longitude: number,
  now: number,
): string | null => {
  try {
    const raw = localStorage.getItem(WEATHER_LOCATION_NAME_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const entry = parsed as LocationNameCacheEntry;
    if (!isFreshLocationNameEntry(entry, locationNameCacheKey(latitude, longitude), now)) {
      return null;
    }
    return entry.name;
  } catch {
    return null;
  }
};

export const writeCachedLocationName = (
  latitude: number,
  longitude: number,
  name: string,
): void => {
  try {
    const entry: LocationNameCacheEntry = {
      key: locationNameCacheKey(latitude, longitude),
      name,
      timestamp: Date.now(),
    };
    localStorage.setItem(
      WEATHER_LOCATION_NAME_CACHE_KEY,
      JSON.stringify(entry),
    );
  } catch {
    // 保存失敗は握り、呼び出し元は地名をそのまま返す
  }
};
