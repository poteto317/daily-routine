import { fetchWeatherDataInStages } from "../weather-api";
import {
  cacheWeatherData,
  updateCachedWeatherLocation,
} from "../weather-cache";
import { isSelectedWeatherLocation } from "../selectedLocation";
import { loadWeatherByCoordinates } from "./pageStateActions";

export const createWeatherPageLoadAction = () => {
  return async (latitude: number, longitude: number) => {
    return loadWeatherByCoordinates({
      latitude,
      longitude,
      fetchWeatherDataInStages,
      isSelectedWeatherLocation,
      cacheWeatherData,
      updateCachedWeatherLocation,
    });
  };
};
