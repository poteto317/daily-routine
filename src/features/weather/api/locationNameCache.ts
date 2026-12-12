const WEATHER_LOCATION_NAME_CACHE_KEY = "weather_location_name_cache";
/** 地名はまれにしか変わらないので、天気の期限とは分ける */
const LOCATION_NAME_CACHE_DURATION = 30 * 24 * 60 * 60 * 1000;
const MAX_LOCATION_NAME_ENTRIES = 10;

type LocationNameCacheEntry = {
  key: string;
  name: string;
  timestamp: number;
};

export const locationNameCacheKey = (
  latitude: number,
  longitude: number,
): string => `${latitude.toFixed(2)},${longitude.toFixed(2)}`;

const isFreshEntry = (
  value: unknown,
  now: number,
): value is LocationNameCacheEntry => {
  if (!value || typeof value !== "object") return false;
  const { key, name, timestamp } = value as Partial<LocationNameCacheEntry>;
  return (
    typeof key === "string" &&
    typeof name === "string" &&
    name.length > 0 &&
    typeof timestamp === "number" &&
    Number.isFinite(timestamp) &&
    // 端末の時計が戻った場合に、期限を超えて残らないようにする
    timestamp <= now &&
    now - timestamp <= LOCATION_NAME_CACHE_DURATION
  );
};

/** 期限内の要素だけを、保存が古い順で返す。読めない値は空とみなす */
const readFreshEntries = (now: number): LocationNameCacheEntry[] => {
  try {
    const raw = localStorage.getItem(WEATHER_LOCATION_NAME_CACHE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value) => isFreshEntry(value, now));
  } catch {
    return [];
  }
};

export const readCachedLocationName = (
  latitude: number,
  longitude: number,
  now: number,
): string | null => {
  const key = locationNameCacheKey(latitude, longitude);
  return readFreshEntries(now).find((entry) => entry.key === key)?.name ?? null;
};

export const writeCachedLocationName = (
  latitude: number,
  longitude: number,
  name: string,
): void => {
  const key = locationNameCacheKey(latitude, longitude);
  const timestamp = Date.now();
  const others = readFreshEntries(timestamp).filter(
    (entry) => entry.key !== key,
  );
  const entries = [...others, { key, name, timestamp }].slice(
    -MAX_LOCATION_NAME_ENTRIES,
  );
  try {
    localStorage.setItem(
      WEATHER_LOCATION_NAME_CACHE_KEY,
      JSON.stringify(entries),
    );
  } catch {
    // 保存失敗は握り、呼び出し元は地名をそのまま返す
  }
};
