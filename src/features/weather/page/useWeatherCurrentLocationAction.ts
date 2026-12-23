import { useCallback } from "react";
import { savePreferredWeatherLocation } from "../weather-cache";
import { WEATHER_STATUS_MESSAGES } from "../texts";
import { getUserLocation } from "./geolocation";
import {
  applyLateWeatherData,
  loadCurrentLocationWeather,
} from "./pageStateActions";
import type {
  LoadWeatherByCoordinates,
  ReplaceWeatherData,
  WeatherPageState,
} from "./types";
import {
  createCurrentLocationErrorState,
  createLocationWeatherStartState,
  createLocationWeatherSuccessState,
} from "./viewStateActions";

type WeatherLocationViewState = Omit<
  WeatherPageState,
  "clearLocationError" | "handleUseCurrentLocation"
>;

type UseWeatherCurrentLocationActionArgs = {
  applyViewState: (patch: Partial<WeatherLocationViewState>) => void;
  loadWeatherByCoordinates: LoadWeatherByCoordinates;
  replaceWeatherData: ReplaceWeatherData;
  setLocationStatus: (locationStatus: string) => void;
};

export const useWeatherCurrentLocationAction = ({
  applyViewState,
  loadWeatherByCoordinates,
  replaceWeatherData,
  setLocationStatus,
}: UseWeatherCurrentLocationActionArgs) => {
  return useCallback(async () => {
    applyViewState(createLocationWeatherStartState());

    try {
      const result = await loadCurrentLocationWeather({
        getUserLocation,
        setLocationStatus,
        savePreferredWeatherLocation,
        loadWeatherByCoordinates,
      });

      applyViewState(createLocationWeatherSuccessState(result));

      void applyLateWeatherData(result, replaceWeatherData);
    } catch {
      applyViewState(
        createCurrentLocationErrorState(WEATHER_STATUS_MESSAGES.locationError),
      );
    }
  }, [
    applyViewState,
    loadWeatherByCoordinates,
    replaceWeatherData,
    setLocationStatus,
  ]);
};
