import { useMemo } from "react";
import { type WeatherPageState } from "./types";
import { createWeatherPageLoadAction } from "./weatherPageLoadAction";
import { createWeatherPageStateResult } from "./weatherPageStateResult";
import { useInitialWeatherState } from "./useInitialWeatherState";
import { useWeatherLocationState } from "./useWeatherLocationState";

export const useWeatherPageState = (): WeatherPageState => {
  const loadWeather = useMemo(() => createWeatherPageLoadAction(), []);
  const { applyViewState, handleRefresh, replaceWeatherData, viewState } =
    useInitialWeatherState({
      loadWeatherByCoordinates: loadWeather,
    });
  const locationState = useWeatherLocationState({
    applyViewState,
    replaceWeatherData,
    loadWeatherByCoordinates: loadWeather,
  });

  return createWeatherPageStateResult({
    weatherData: viewState.weatherData,
    isLoading: viewState.isLoading,
    isLocationLoading: viewState.isLocationLoading,
    refreshStatus: viewState.refreshStatus,
    error: viewState.error,
    locationError: viewState.locationError,
    locationStatus: viewState.locationStatus,
    clearLocationError: locationState.clearLocationError,
    handleUseCurrentLocation: locationState.handleUseCurrentLocation,
    handleRefresh,
  });
};
