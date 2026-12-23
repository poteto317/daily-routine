import { WEATHER_CONSOLE_MESSAGES } from "../texts";
import { buildNominatimReverseUrl } from "./nominatimUrl";
import {
  locationNameCacheKey,
  readCachedLocationName,
  writeCachedLocationName,
} from "./locationNameCache";

const LOCATION_NAME_TIMEOUT_MS = 3_000;

/** 地名が分からないときの表示 */
export const formatCoordinates = (latitude: number, longitude: number) =>
  `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`;

const pickAddressName = (
  address: Record<string, unknown> | undefined,
): string | null => {
  if (!address) return null;
  const candidates = [
    address.city,
    address.town,
    address.village,
    address.county,
    address.state,
  ];
  for (const value of candidates) {
    if (typeof value === "string" && value.length > 0) return value;
  }
  return null;
};

const requestLocationName = async (
  latitude: number,
  longitude: number,
): Promise<string> => {
  try {
    const response = await fetch(
      buildNominatimReverseUrl(latitude, longitude),
      {
        signal: AbortSignal.timeout(LOCATION_NAME_TIMEOUT_MS),
      },
    );

    if (!response.ok) return formatCoordinates(latitude, longitude);

    const data = await response.json();
    const name = pickAddressName(data.address);
    if (name) {
      writeCachedLocationName(latitude, longitude, name);
      return name;
    }

    return formatCoordinates(latitude, longitude);
  } catch (error) {
    console.error(WEATHER_CONSOLE_MESSAGES.locationFetchFailed, error);
    return formatCoordinates(latitude, longitude);
  }
};

/** 取得中の地名。同じ丸め座標への呼び出しを 1 本にまとめる */
const pendingNames = new Map<string, Promise<string>>();

export const resetPendingLocationNamesForTests = (): void => {
  pendingNames.clear();
};

export const getLocationName = (
  latitude: number,
  longitude: number,
): Promise<string> => {
  const cached = readCachedLocationName(latitude, longitude, Date.now());
  if (cached !== null) return Promise.resolve(cached);

  const key = locationNameCacheKey(latitude, longitude);
  const pending = pendingNames.get(key);
  if (pending) return pending;

  const request = requestLocationName(latitude, longitude).finally(() => {
    pendingNames.delete(key);
  });
  pendingNames.set(key, request);
  return request;
};
