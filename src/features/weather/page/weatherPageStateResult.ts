import type { WeatherPageState } from "./types";

type WeatherPageStateResultArgs = WeatherPageState;

export const createWeatherPageStateResult = ({
  clearLocationError,
  error,
  handleRefresh,
  handleUseCurrentLocation,
  isLoading,
  isLocationLoading,
  locationError,
  locationStatus,
  refreshStatus,
  weatherData,
}: WeatherPageStateResultArgs): WeatherPageState => {
  return {
    weatherData,
    isLoading,
    isLocationLoading,
    refreshStatus,
    error,
    locationError,
    locationStatus,
    clearLocationError,
    handleUseCurrentLocation,
    handleRefresh,
  };
};
