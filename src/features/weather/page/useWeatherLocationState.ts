import type {
  LoadWeatherByCoordinates,
  ReplaceWeatherData,
  WeatherPageState,
} from "./types";
import { useWeatherLocationActionHandlers } from "./useWeatherLocationActionHandlers";

type WeatherLocationViewState = Omit<
  WeatherPageState,
  "clearLocationError" | "handleUseCurrentLocation"
>;

type UseWeatherLocationStateArgs = {
  applyViewState: (patch: Partial<WeatherLocationViewState>) => void;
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
