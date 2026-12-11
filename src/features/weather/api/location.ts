import { WEATHER_CONSOLE_MESSAGES } from "../texts";
import { buildNominatimReverseUrl } from "./nominatimUrl";
import {
  readCachedLocationName,
  writeCachedLocationName,
} from "./locationNameCache";

const getFallbackLocation = (latitude: number, longitude: number) =>
  `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`;

const pickAddressName = (address: Record<string, unknown> | undefined): string | null => {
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

export const getLocationName = async (
  latitude: number,
  longitude: number,
): Promise<string> => {
  const cached = readCachedLocationName(latitude, longitude, Date.now());
  if (cached !== null) return cached;

  try {
    const response = await fetch(buildNominatimReverseUrl(latitude, longitude), {
      headers: {
        "User-Agent": "DailyRoutineApp/1.0",
      },
    });

    if (!response.ok) return getFallbackLocation(latitude, longitude);

    const data = await response.json();
    const name = pickAddressName(data.address);
    if (name) {
      writeCachedLocationName(latitude, longitude, name);
      return name;
    }

    return getFallbackLocation(latitude, longitude);
  } catch (error) {
    console.error(WEATHER_CONSOLE_MESSAGES.locationFetchFailed, error);
    return getFallbackLocation(latitude, longitude);
  }
};
