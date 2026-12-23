import type { WeatherPageState } from "./types";

type WeatherPageStateResultArgs = WeatherPageState;

export const createWeatherPageStateResult = ({
  clearLocationError,
  error,
  handleUseCurrentLocation,
  isLoading,
  isLocationLoading,
  locationError,
  locationStatus,
  weatherData,
}: WeatherPageStateResultArgs): WeatherPageState => {
  return {
    weatherData,
    isLoading,
    isLocationLoading,
    error,
    locationError,
    locationStatus,
    clearLocationError,
    handleUseCurrentLocation,
  };
};
