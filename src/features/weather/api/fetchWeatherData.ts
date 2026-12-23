import { fetchForecast } from "./fetchForecast";
import { formatCoordinates, getLocationName } from "./location";
import { mapDailyForecasts, mapHourlyForecasts } from "./mapForecasts";
import { type WeatherData } from "./types";

export type StagedWeatherData = {
  /** 地名がまだのときは、座標の表示が入る */
  weatherData: WeatherData;
  /** 後で決まる地名。予報と一緒に決まっていれば null */
  lateLocation: Promise<string> | null;
};

/** 予報と地名を同時に取りに行き、地名を待たずに予報を返す */
export const fetchWeatherDataInStages = async (
  latitude: number,
  longitude: number,
  includeHourly: boolean,
): Promise<StagedWeatherData> => {
  const forecast = fetchForecast(latitude, longitude, includeHourly);
  let settledLocation: string | null = null;
  const location = getLocationName(latitude, longitude).then((name) => {
    settledLocation = name;
    return name;
  });

  const data = await forecast;

  return {
    weatherData: {
      location: settledLocation ?? formatCoordinates(latitude, longitude),
      lastUpdated: new Date().toISOString(),
      forecasts: mapDailyForecasts(data),
      hourly: includeHourly ? mapHourlyForecasts(data) : undefined,
    },
    lateLocation: settledLocation === null ? location : null,
  };
};

export const fetchWeatherData = async (
  latitude: number = 35.6762,
  longitude: number = 139.6503,
  includeHourly: boolean = false,
): Promise<WeatherData> => {
  const { weatherData, lateLocation } = await fetchWeatherDataInStages(
    latitude,
    longitude,
    includeHourly,
  );
  return lateLocation
    ? { ...weatherData, location: await lateLocation }
    : weatherData;
};
