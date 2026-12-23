import { WEATHER_STATUS_MESSAGES } from "../texts";
import { getWeatherFetchErrorMessage } from "./error";
import { buildForecastUrl } from "./request";
import type { OpenMeteoResponse } from "./types";

const FORECAST_TIMEOUT_MS = 10_000;

/** 中断するのは時間切れだけなので、AbortError で届くブラウザでも時間切れとみなす */
const isTimeout = (error: unknown) =>
  error instanceof DOMException &&
  (error.name === "TimeoutError" || error.name === "AbortError");

const requestForecast = async (url: string): Promise<OpenMeteoResponse> => {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(FORECAST_TIMEOUT_MS),
    });
    if (!response.ok)
      throw new Error(getWeatherFetchErrorMessage(response.status));
    return await response.json();
  } catch (error) {
    if (isTimeout(error)) {
      throw new Error(WEATHER_STATUS_MESSAGES.fetchTimeout, { cause: error });
    }
    throw error;
  }
};

/** 取得中の予報。先読みと画面が同じ予報を求めたら、1 つの要求にまとめる */
const pendingForecasts = new Map<string, Promise<OpenMeteoResponse>>();

export const resetPendingForecastsForTests = (): void => {
  pendingForecasts.clear();
};

/** 予報を取得する。本文を読み終えるまでに時間切れになったら、専用のメッセージのエラーにする */
export const fetchForecast = (
  latitude: number,
  longitude: number,
  includeHourly: boolean,
): Promise<OpenMeteoResponse> => {
  const url = buildForecastUrl(latitude, longitude, includeHourly);
  const pending = pendingForecasts.get(url);
  if (pending) return pending;

  const request = requestForecast(url).finally(() => {
    pendingForecasts.delete(url);
  });
  pendingForecasts.set(url, request);
  return request;
};
