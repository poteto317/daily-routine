/**
 * 天気予報の事前ロード用hook
 * アプリケーション起動時に天気データを先読みしてキャッシュする
 */

import { useEffect } from "react";
import { getSelectedWeatherLocation } from "./selectedLocation";
import { WEATHER_CONSOLE_MESSAGES } from "./texts";
import {
  readRawWeatherCache,
  shouldSkipWeatherPreload,
} from "./preload/shouldSkipWeatherPreload";

/**
 * 天気データを事前にロードするhook
 * バックグラウンドで天気データを取得してキャッシュする
 */
export const usePreloadWeather = () => {
  useEffect(() => {
    const preloadWeather = async () => {
      try {
        const { latitude, longitude } = getSelectedWeatherLocation();

        if (
          shouldSkipWeatherPreload(
            readRawWeatherCache(),
            latitude,
            longitude,
            Date.now(),
          )
        ) {
          return;
        }

        // TanStack Query をホーム画面の最初の読み込みに含めないため、先読みの時点で読み込む
        const { createWeatherPageLoadAction } =
          await import("./page/weatherPageLoadAction");
        // 地名を待たずに保存するので、その間に画面を開いても取り直しにならない
        await createWeatherPageLoadAction()(latitude, longitude);
        console.log(WEATHER_CONSOLE_MESSAGES.preloadSuccess);
      } catch (error) {
        console.warn(WEATHER_CONSOLE_MESSAGES.preloadFailed, error);
      }
    };

    const timer = setTimeout(preloadWeather, 1000);

    return () => clearTimeout(timer);
  }, []);
};
