import type { WeatherData } from "../api";
import type { WeatherPageViewState } from "./types";

type WeatherLoadResult = {
  weatherData: WeatherData;
  locationStatus: string;
};

export const createInitialWeatherPageState = (): WeatherPageViewState => {
  return {
    weatherData: null,
    isLoading: true,
    isLocationLoading: false,
    refreshStatus: "idle",
    error: null,
    locationError: null,
    locationStatus: "",
  };
};

export const createLocationWeatherStartState =
  (): Partial<WeatherPageViewState> => {
    return {
      error: null,
      locationError: null,
      isLocationLoading: true,
    };
  };

/** 端末に保存した予報を表示する。古ければ、取り直している間の表示になる */
export const createStoredWeatherState = (
  weatherData: WeatherData,
  isStale: boolean,
): Partial<WeatherPageViewState> => {
  return {
    weatherData,
    refreshStatus: isStale ? "refreshing" : "idle",
    isLoading: false,
  };
};

/** 取り直しの開始。表示できる予報が無ければ、読み込み中の表示に戻す */
export const createWeatherLoadStartState = (
  hasWeatherData: boolean,
): Partial<WeatherPageViewState> => {
  return hasWeatherData
    ? { refreshStatus: "refreshing" }
    : { isLoading: true, error: null };
};

export const createWeatherLoadSuccessState = (
  weatherData: WeatherData,
): Partial<WeatherPageViewState> => {
  return {
    weatherData,
    refreshStatus: "idle",
    error: null,
    isLoading: false,
  };
};

/** 取得の失敗。表示できる予報があれば残して帯で知らせ、message は使わない */
export const createWeatherLoadErrorState = (
  message: string,
  hasWeatherData: boolean,
): Partial<WeatherPageViewState> => {
  return hasWeatherData
    ? { refreshStatus: "failed" }
    : { error: message, locationStatus: "", isLoading: false };
};

export const createLocationWeatherSuccessState = (
  result: WeatherLoadResult,
): Partial<WeatherPageViewState> => {
  return {
    weatherData: result.weatherData,
    locationStatus: result.locationStatus,
    refreshStatus: "idle",
    isLocationLoading: false,
  };
};

export const createCurrentLocationErrorState = (
  message: string,
): Partial<WeatherPageViewState> => {
  return {
    locationStatus: "",
    locationError: message,
    isLocationLoading: false,
  };
};

export const createLocationErrorClearedState =
  (): Partial<WeatherPageViewState> => {
    return {
      locationError: null,
    };
  };
