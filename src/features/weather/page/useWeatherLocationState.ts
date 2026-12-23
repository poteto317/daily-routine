import type {
  LoadWeatherByCoordinates,
  ReplaceWeatherData,
  WeatherPageViewState,
} from "./types";
import { useWeatherLocationActionHandlers } from "./useWeatherLocationActionHandlers";

type UseWeatherLocationStateArgs = {
  applyViewState: (patch: Partial<WeatherPageViewState>) => void;
  loadWeatherByCoordinates: LoadWeatherByCoordinates;
  replaceWeatherData: ReplaceWeatherData;
};

export const useWeatherLocationState = ({
  applyViewState,
  loadWeatherByCoordinates,
  replaceWeatherData,
}: UseWeatherLocationStateArgs) => {
  return useWeatherLocationActionHandlers({
    applyViewState,
    loadWeatherByCoordinates,
    replaceWeatherData,
  });
};
