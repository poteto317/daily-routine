import type { QueryClient } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/queryClient";
import { fetchSharedWeatherDataInStages } from "../query/weatherQuery";
import {
  cacheWeatherData,
  updateCachedWeatherLocation,
} from "../weather-cache";
import { isSelectedWeatherLocation } from "../selectedLocation";
import { loadWeatherByCoordinates } from "./pageStateActions";

/**
 * 天気の取得処理を作る。
 * 共有の QueryClient を通すので、起動時の先読みの途中で画面を開いても通信は 1 回にまとまる
 */
export const createWeatherPageLoadAction = (
  queryClient: QueryClient = getQueryClient(),
) => {
  return async (latitude: number, longitude: number) => {
    return loadWeatherByCoordinates({
      latitude,
      longitude,
      fetchWeatherDataInStages: (...args) =>
        fetchSharedWeatherDataInStages(queryClient, ...args),
      isSelectedWeatherLocation,
      cacheWeatherData,
      updateCachedWeatherLocation,
    });
  };
};
