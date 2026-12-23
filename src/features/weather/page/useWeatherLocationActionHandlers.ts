import { useCallback } from "react";
import type {
  LoadWeatherByCoordinates,
  ReplaceWeatherData,
  WeatherPageViewState,
} from "./types";
import { createWeatherLocationActionHandlersResult } from "./weatherLocationActionHandlersResult";
import { createLocationErrorClearedState } from "./viewStateActions";
import { useWeatherCurrentLocationAction } from "./useWeatherCurrentLocationAction";

type UseWeatherLocationActionHandlersArgs = {
  applyViewState: (patch: Partial<WeatherPageViewState>) => void;
  loadWeatherByCoordinates: LoadWeatherByCoordinates;
  replaceWeatherData: ReplaceWeatherData;
};

export const useWeatherLocationActionHandlers = ({
  applyViewState,
  loadWeatherByCoordinates,
  replaceWeatherData,
}: UseWeatherLocationActionHandlersArgs) => {
  const updateLocationStatus = useCallback(
    (locationStatus: string) => {
      applyViewState({ locationStatus });
    },
    [applyViewState],
  );

  const handleUseCurrentLocation = useWeatherCurrentLocationAction({
    applyViewState,
    loadWeatherByCoordinates,
    replaceWeatherData,
    setLocationStatus: updateLocationStatus,
  });

  const clearLocationError = useCallback(() => {
    applyViewState(createLocationErrorClearedState());
  }, [applyViewState]);

  return createWeatherLocationActionHandlersResult({
    clearLocationError,
    handleUseCurrentLocation,
  });
};
