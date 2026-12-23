import { type WeatherData } from "../api";

/** 先に表示する予報と、後から届く地名入りの予報 */
export type LoadedWeather = {
  weatherData: WeatherData;
  /** 地名を入れた予報。地名が分からなければ null に解決する。待つものが無ければ null */
  lateWeatherData: Promise<WeatherData | null> | null;
};

export type LoadWeatherByCoordinates = (
  latitude: number,
  longitude: number,
) => Promise<LoadedWeather>;

/** 表示中の予報が shown のままなら next に替える */
export type ReplaceWeatherData = (
  shown: WeatherData,
  next: WeatherData,
) => void;

export interface WeatherPageState {
  weatherData: WeatherData | null;
  isLoading: boolean;
  isLocationLoading: boolean;
  error: string | null;
  locationError: string | null;
  locationStatus: string;
  clearLocationError: () => void;
  handleUseCurrentLocation: () => Promise<void>;
}
