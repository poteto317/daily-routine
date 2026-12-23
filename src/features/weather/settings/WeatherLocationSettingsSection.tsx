"use client";

import { useState, useSyncExternalStore } from "react";
import {
  clearPreferredWeatherLocation,
  clearWeatherCache,
  getPreferredWeatherLocation,
} from "../weather-cache";
import { WEATHER_LOCATION_SETTINGS_TEXT } from "../texts";

// storage イベントは別タブの変更だけを通知する。同じタブの変更は再描画で読み直す
const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};
const hasSavedLocation = () => getPreferredWeatherLocation() !== null;
const hasSavedLocationOnServer = () => false;

export const WeatherLocationSettingsSection = () => {
  const hasLocation = useSyncExternalStore(
    subscribe,
    hasSavedLocation,
    hasSavedLocationOnServer,
  );
  const [isReset, setIsReset] = useState(false);

  const handleReset = () => {
    clearPreferredWeatherLocation();
    // 東京に近い現在地のキャッシュが、東京の表示に使われないようにする
    clearWeatherCache();
    setIsReset(true);
  };

  return (
    <section>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-black mb-3">
        {WEATHER_LOCATION_SETTINGS_TEXT.title}
      </h2>
      <p className="text-xs text-gray-500 dark:text-gray-600 mb-3">
        {WEATHER_LOCATION_SETTINGS_TEXT.description}
      </p>
      <button
        type="button"
        onClick={handleReset}
        disabled={!hasLocation}
        className="px-3 py-2 text-sm bg-gray-200 dark:bg-gray-300 text-gray-700 dark:text-gray-800 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-400 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {WEATHER_LOCATION_SETTINGS_TEXT.reset}
      </button>
      <p
        role="status"
        className="mt-2 text-sm text-gray-600 dark:text-gray-700"
      >
        {!hasLocation &&
          (isReset
            ? WEATHER_LOCATION_SETTINGS_TEXT.done
            : WEATHER_LOCATION_SETTINGS_TEXT.empty)}
      </p>
    </section>
  );
};
