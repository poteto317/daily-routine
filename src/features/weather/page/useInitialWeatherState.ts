import { useCallback, useEffect, useState } from "react";
import {
  getCachedWeatherData,
  getPreferredWeatherLocation,
} from "../weather-cache";
import { WEATHER_STATUS_MESSAGES } from "../texts";
import type { LoadWeatherByCoordinates, ReplaceWeatherData } from "./types";
import {
  applyLateWeatherData,
  getWeatherErrorMessage,
  loadInitialWeatherState,
} from "./pageStateActions";
import {
  createInitialWeatherErrorState,
  createInitialWeatherPageState,
  createInitialWeatherSuccessState,
} from "./viewStateActions";

type WeatherViewState = ReturnType<typeof createInitialWeatherPageState>;

type UseInitialWeatherStateArgs = {
  loadWeatherByCoordinates: LoadWeatherByCoordinates;
};

export const useInitialWeatherState = ({
  loadWeatherByCoordinates,
}: UseInitialWeatherStateArgs) => {
  const [viewState, setViewState] = useState(createInitialWeatherPageState);

  const applyViewState = (patch: Partial<WeatherViewState>) => {
    setViewState((current) => ({ ...current, ...patch }));
  };

  const replaceWeatherData = useCallback<ReplaceWeatherData>((shown, next) => {
    setViewState((current) =>
      current.weatherData === shown
        ? { ...current, weatherData: next }
        : current,
    );
  }, []);

  useEffect(() => {
    const loadWeatherData = async () => {
      try {
        const result = await loadInitialWeatherState({
          preferredLocation: getPreferredWeatherLocation(),
          getCachedWeatherData,
          loadWeatherByCoordinates,
        });

        applyViewState(createInitialWeatherSuccessState(result));

        if (result.fromCache) {
          console.log(WEATHER_STATUS_MESSAGES.cacheLoaded);
        }

        await applyLateWeatherData(result, replaceWeatherData);
      } catch (err) {
        applyViewState(
          createInitialWeatherErrorState(getWeatherErrorMessage(err)),
        );
      }
    };

    loadWeatherData();
  }, [loadWeatherByCoordinates, replaceWeatherData]);

  return {
    applyViewState,
    replaceWeatherData,
    viewState,
  };
};
