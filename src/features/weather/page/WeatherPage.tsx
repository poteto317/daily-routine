"use client";

import { useRef } from "react";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";
import { WeatherDataView } from "./WeatherDataView";
import { useWeatherPageState } from "./useWeatherPageState";
import { WeatherRefreshBanner } from "./WeatherRefreshBanner";
import { WEATHER_PAGE_TEXT, WEATHER_REFRESH_TEXT } from "../texts";

export const WeatherPage = () => {
  const {
    weatherData,
    isLoading,
    isLocationLoading,
    refreshStatus,
    error,
    locationError,
    locationStatus,
    clearLocationError,
    handleUseCurrentLocation,
    handleRefresh,
  } = useWeatherPageState();

  const mainRef = useRef<HTMLElement>(null);

  const handleRetry = () => {
    // 読み込み中の表示に替わってボタンが無くなるので、フォーカスを残る要素へ移す
    mainRef.current?.focus();
    handleRefresh();
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-sky-50 to-blue-100 dark:from-slate-400 dark:to-slate-300">
      <main ref={mainRef} tabIndex={-1} className="max-w-4xl mx-auto px-4 py-8">
        <p role="status" className="sr-only">
          {refreshStatus !== "idle" && WEATHER_REFRESH_TEXT[refreshStatus]}
        </p>
        {isLoading && <LoadingState locationStatus={locationStatus} />}
        {error && !isLoading && (
          <ErrorState error={error} onRetry={handleRetry} />
        )}
        {weatherData && !isLoading && (
          <>
            {locationError && (
              <div className="mb-4 p-3 bg-yellow-50 dark:bg-yellow-100 border border-yellow-300 rounded-lg flex items-center justify-between">
                <p className="text-sm text-yellow-800 dark:text-yellow-900">
                  {locationError}
                </p>
                <button
                  type="button"
                  onClick={clearLocationError}
                  className="ml-4 text-yellow-600 dark:text-yellow-800 hover:text-yellow-800 dark:hover:text-yellow-900 font-bold"
                  aria-label={WEATHER_PAGE_TEXT.dismissLocationErrorLabel}
                >
                  <span aria-hidden="true">✕</span>
                </button>
              </div>
            )}
            {refreshStatus !== "idle" && (
              <WeatherRefreshBanner
                status={refreshStatus}
                onRefresh={handleRefresh}
                focusFallbackRef={mainRef}
              />
            )}
            <WeatherDataView
              data={weatherData}
              isLocationLoading={isLocationLoading}
              onUseCurrentLocation={handleUseCurrentLocation}
            />
          </>
        )}
      </main>
    </div>
  );
};
