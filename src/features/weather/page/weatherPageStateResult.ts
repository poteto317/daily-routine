import { pickFields } from "@/lib/pickFields";
import type { WeatherPageState } from "./types";

type WeatherPageStateResultArgs = WeatherPageState;

export const createWeatherPageStateResult = (
  args: WeatherPageStateResultArgs,
): WeatherPageState =>
  pickFields(
    args,
    "weatherData",
    "isLoading",
    "isLocationLoading",
    "refreshStatus",
    "error",
    "locationError",
    "locationStatus",
    "clearLocationError",
    "handleUseCurrentLocation",
    "handleRefresh",
  );
