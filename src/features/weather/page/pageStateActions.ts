import type { StagedWeatherData, WeatherData } from "../api";
import { WEATHER_STATUS_MESSAGES } from "../texts";
import type {
  LoadedWeather,
  LoadWeatherByCoordinates,
  ReplaceWeatherData,
} from "./types";

type WeatherCoordinates = {
  latitude: number;
  longitude: number;
};

type FetchWeatherDataInStages = (
  latitude: number,
  longitude: number,
  includeHourly: boolean,
) => Promise<StagedWeatherData>;

type CacheWeatherData = (
  data: WeatherData,
  latitude: number,
  longitude: number,
) => void;

type UpdateCachedWeatherLocation = (
  weatherData: WeatherData,
  latitude: number,
  longitude: number,
  location: string,
) => void;

type LoadWeatherByCoordinatesArgs = {
  latitude: number;
  longitude: number;
  fetchWeatherDataInStages: FetchWeatherDataInStages;
  isSelectedWeatherLocation: (latitude: number, longitude: number) => boolean;
  cacheWeatherData: CacheWeatherData;
  updateCachedWeatherLocation: UpdateCachedWeatherLocation;
};

type UseCurrentLocationArgs = {
  getUserLocation: (
    setLocationStatus: (status: string) => void,
  ) => Promise<WeatherCoordinates>;
  setLocationStatus: (status: string) => void;
  savePreferredWeatherLocation: (latitude: number, longitude: number) => void;
  loadWeatherByCoordinates: LoadWeatherByCoordinates;
};

type CurrentLocationResult = LoadedWeather & {
  locationStatus: string;
};

export const getWeatherErrorMessage = (error: unknown): string => {
  return error instanceof Error
    ? error.message
    : WEATHER_STATUS_MESSAGES.fetchError;
};

type NameWeatherDataArgs = {
  weatherData: WeatherData;
  latitude: number;
  longitude: number;
  lateLocation: Promise<string>;
  updateCachedWeatherLocation: UpdateCachedWeatherLocation;
};

/** 後から決まる地名を、保存した予報と、返す予報に入れる */
export const nameWeatherData = async ({
  weatherData,
  latitude,
  longitude,
  lateLocation,
  updateCachedWeatherLocation,
}: NameWeatherDataArgs): Promise<WeatherData | null> => {
  const location = await lateLocation;
  // 地名が分からず座標のままなら、替えるものが無い
  if (location === weatherData.location) return null;
  updateCachedWeatherLocation(weatherData, latitude, longitude, location);
  return { ...weatherData, location };
};

export const loadWeatherByCoordinates = async ({
  latitude,
  longitude,
  fetchWeatherDataInStages,
  isSelectedWeatherLocation,
  cacheWeatherData,
  updateCachedWeatherLocation,
}: LoadWeatherByCoordinatesArgs): Promise<LoadedWeather> => {
  const { weatherData, lateLocation } = await fetchWeatherDataInStages(
    latitude,
    longitude,
    true,
  );
  // 取得の間に場所が替わったら、前の場所の予報で上書きしない
  if (isSelectedWeatherLocation(latitude, longitude)) {
    cacheWeatherData(weatherData, latitude, longitude);
  }
  return {
    weatherData,
    lateWeatherData: lateLocation
      ? nameWeatherData({
          weatherData,
          latitude,
          longitude,
          lateLocation,
          updateCachedWeatherLocation,
        })
      : null,
  };
};

/** 表示した予報を、地名が後から決まったら地名入りの予報に替える */
export const applyLateWeatherData = async (
  { weatherData, lateWeatherData }: LoadedWeather,
  replaceWeatherData: ReplaceWeatherData,
): Promise<void> => {
  const named = await lateWeatherData;
  if (named) replaceWeatherData(weatherData, named);
};

export const loadCurrentLocationWeather = async ({
  getUserLocation,
  setLocationStatus,
  savePreferredWeatherLocation,
  loadWeatherByCoordinates,
}: UseCurrentLocationArgs): Promise<CurrentLocationResult> => {
  const location = await getUserLocation(setLocationStatus);
  savePreferredWeatherLocation(location.latitude, location.longitude);
  const loaded = await loadWeatherByCoordinates(
    location.latitude,
    location.longitude,
  );

  return {
    ...loaded,
    locationStatus: WEATHER_STATUS_MESSAGES.currentLocation,
  };
};
