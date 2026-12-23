import { useCallback, useEffect, useState } from "react";
import type { WeatherData } from "../api";
import { getSelectedWeatherLocation } from "../selectedLocation";
import { WEATHER_STATUS_MESSAGES } from "../texts";
import {
  applyLateWeatherData,
  getWeatherErrorMessage,
} from "./pageStateActions";
import { loadMissingLocationName, readStoredWeather } from "./storedWeather";
import type {
  LoadWeatherByCoordinates,
  ReplaceWeatherData,
  WeatherPageViewState,
} from "./types";
import {
  createInitialWeatherPageState,
  createStoredWeatherState,
  createWeatherLoadErrorState,
  createWeatherLoadStartState,
  createWeatherLoadSuccessState,
} from "./viewStateActions";

type UseInitialWeatherStateArgs = {
  loadWeatherByCoordinates: LoadWeatherByCoordinates;
};

export const useInitialWeatherState = ({
  loadWeatherByCoordinates,
}: UseInitialWeatherStateArgs) => {
  const [viewState, setViewState] = useState(createInitialWeatherPageState);

  const applyViewState = useCallback((patch: Partial<WeatherPageViewState>) => {
    setViewState((current) => ({ ...current, ...patch }));
  }, []);

  /** 表示中の予報（まだ無ければ null）が shown のままなら替える。別の予報に替わった後に届いた結果を捨てる */
  const applyIfShown = useCallback(
    (shown: WeatherData | null, patch: Partial<WeatherPageViewState>) => {
      setViewState((current) =>
        current.weatherData === shown ? { ...current, ...patch } : current,
      );
    },
    [],
  );

  const replaceWeatherData = useCallback<ReplaceWeatherData>(
    (shown, next) => applyIfShown(shown, { weatherData: next }),
    [applyIfShown],
  );

  const loadSelectedLocation = useCallback(
    async (shown: WeatherData | null) => {
      try {
        const { latitude, longitude } = getSelectedWeatherLocation();
        const loaded = await loadWeatherByCoordinates(latitude, longitude);
        applyIfShown(shown, createWeatherLoadSuccessState(loaded.weatherData));
        await applyLateWeatherData(loaded, replaceWeatherData);
      } catch (error) {
        applyIfShown(
          shown,
          createWeatherLoadErrorState(
            getWeatherErrorMessage(error),
            shown !== null,
          ),
        );
      }
    },
    [applyIfShown, loadWeatherByCoordinates, replaceWeatherData],
  );

  useEffect(() => {
    const loadInitialWeather = async () => {
      const stored = readStoredWeather();
      if (!stored) return loadSelectedLocation(null);

      const { weatherData, isStale } = stored;
      applyViewState(createStoredWeatherState(weatherData, isStale));
      console.log(WEATHER_STATUS_MESSAGES.cacheLoaded);
      if (isStale) return loadSelectedLocation(weatherData);

      return applyLateWeatherData(
        { weatherData, lateWeatherData: loadMissingLocationName(stored) },
        replaceWeatherData,
      );
    };

    void loadInitialWeather();
  }, [applyViewState, loadSelectedLocation, replaceWeatherData]);

  const { isLoading, refreshStatus, weatherData } = viewState;
  const handleRefresh = useCallback(() => {
    if (isLoading || refreshStatus === "refreshing") return;
    applyViewState(createWeatherLoadStartState(weatherData !== null));
    void loadSelectedLocation(weatherData);
  }, [
    applyViewState,
    isLoading,
    loadSelectedLocation,
    refreshStatus,
    weatherData,
  ]);

  return {
    applyViewState,
    handleRefresh,
    replaceWeatherData,
    viewState,
  };
};
