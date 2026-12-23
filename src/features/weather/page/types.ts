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

/** 前回の予報を表示しながらの取り直し */
export type WeatherRefreshStatus = "idle" | "refreshing" | "failed";

export interface WeatherPageViewState {
  weatherData: WeatherData | null;
  isLoading: boolean;
  isLocationLoading: boolean;
  refreshStatus: WeatherRefreshStatus;
  error: string | null;
  locationError: string | null;
  locationStatus: string;
}

export interface WeatherPageState extends WeatherPageViewState {
  clearLocationError: () => void;
  handleUseCurrentLocation: () => Promise<void>;
  /** 選択中の場所の予報を取り直す。取得中なら何もしない */
  handleRefresh: () => void;
}
