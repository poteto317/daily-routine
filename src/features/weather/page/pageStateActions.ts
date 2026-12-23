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
  cacheWeatherData: CacheWeatherData;
  updateCachedWeatherLocation: UpdateCachedWeatherLocation;
};

type LoadInitialWeatherStateArgs = {
  preferredLocation: WeatherCoordinates | null;
  getCachedWeatherData: (
    latitude: number,
    longitude: number,
  ) => WeatherData | null;
  loadWeatherByCoordinates: LoadWeatherByCoordinates;
};

type UseCurrentLocationArgs = {
  getUserLocation: (
    setLocationStatus: (status: string) => void,
  ) => Promise<WeatherCoordinates>;
  setLocationStatus: (status: string) => void;
  savePreferredWeatherLocation: (latitude: number, longitude: number) => void;
  loadWeatherByCoordinates: LoadWeatherByCoordinates;
};

type InitialWeatherState = LoadedWeather & {
  locationStatus: string;
  fromCache: boolean;
};

type CurrentLocationResult = LoadedWeather & {
  locationStatus: string;
};

const TOKYO_COORDINATES: WeatherCoordinates = {
  latitude: 35.6762,
  longitude: 139.6503,
};

export const getWeatherErrorMessage = (error: unknown): string => {
  return error instanceof Error
    ? error.message
    : WEATHER_STATUS_MESSAGES.fetchError;
};

const resolveInitialWeatherCoordinates = (
  preferredLocation: WeatherCoordinates | null,
): WeatherCoordinates => {
  return preferredLocation ?? TOKYO_COORDINATES;
};

const getInitialLocationStatus = (hasPreferredLocation: boolean): string => {
  return hasPreferredLocation
    ? WEATHER_STATUS_MESSAGES.currentLocation
    : WEATHER_STATUS_MESSAGES.tokyoLocation;
};

export const loadWeatherByCoordinates = async ({
  latitude,
  longitude,
  fetchWeatherDataInStages,
  cacheWeatherData,
  updateCachedWeatherLocation,
}: LoadWeatherByCoordinatesArgs): Promise<LoadedWeather> => {
  const { weatherData, lateLocation } = await fetchWeatherDataInStages(
    latitude,
    longitude,
    true,
  );
  cacheWeatherData(weatherData, latitude, longitude);
  if (!lateLocation) return { weatherData, lateWeatherData: null };

  const lateWeatherData = lateLocation.then((location) => {
    // 地名が分からず座標のままなら、替えるものが無い
    if (location === weatherData.location) return null;
    updateCachedWeatherLocation(weatherData, latitude, longitude, location);
    return { ...weatherData, location };
  });
  return { weatherData, lateWeatherData };
};

/** 表示した予報を、地名が後から決まったら地名入りの予報に替える */
export const applyLateWeatherData = async (
  { weatherData, lateWeatherData }: LoadedWeather,
  replaceWeatherData: ReplaceWeatherData,
): Promise<void> => {
  const named = await lateWeatherData;
  if (named) replaceWeatherData(weatherData, named);
};

export const loadInitialWeatherState = async ({
  preferredLocation,
  getCachedWeatherData,
  loadWeatherByCoordinates,
}: LoadInitialWeatherStateArgs): Promise<InitialWeatherState> => {
  const coordinates = resolveInitialWeatherCoordinates(preferredLocation);
  const hasPreferredLocation = Boolean(preferredLocation);
  const cached = getCachedWeatherData(
    coordinates.latitude,
    coordinates.longitude,
  );

  if (cached) {
    return {
      weatherData: cached,
      lateWeatherData: null,
      locationStatus: "",
      fromCache: true,
    };
  }

  const loaded = await loadWeatherByCoordinates(
    coordinates.latitude,
    coordinates.longitude,
  );

  return {
    ...loaded,
    locationStatus: getInitialLocationStatus(hasPreferredLocation),
    fromCache: false,
  };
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
