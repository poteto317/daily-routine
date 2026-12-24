import { WEATHER_PREFERRED_LOCATION_KEY } from "./constants";
import { WEATHER_CONSOLE_MESSAGES } from "../texts";

type PreferredWeatherLocation = {
  latitude: number;
  longitude: number;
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
