import { WEATHER_STATUS_MESSAGES } from "../texts";
import { getWeatherFetchErrorMessage } from "./error";
import { buildForecastUrl } from "./request";
import type { OpenMeteoResponse } from "./types";

const FORECAST_TIMEOUT_MS = 10_000;

/** 中断するのは時間切れだけなので、AbortError で届くブラウザでも時間切れとみなす */
const isTimeout = (error: unknown) =>
  error instanceof DOMException &&
  (error.name === "TimeoutError" || error.name === "AbortError");

/** 予報を取得する。本文を読み終えるまでに時間切れになったら、専用のメッセージのエラーにする */
export const fetchForecast = async (
  latitude: number,
  longitude: number,
  includeHourly: boolean,
): Promise<OpenMeteoResponse> => {
  try {
    const response = await fetch(
      buildForecastUrl(latitude, longitude, includeHourly),
      { signal: AbortSignal.timeout(FORECAST_TIMEOUT_MS) },
    );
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
