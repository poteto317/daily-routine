import React from "react";
import { render, waitFor } from "@testing-library/react";
import { usePreloadWeather } from "../usePreloadWeather";
import * as weatherApi from "../weather-api";
import * as weatherCache from "../weather-cache";
import * as preloadSkip from "../preload/shouldSkipWeatherPreload";
import { WEATHER_CONSOLE_MESSAGES } from "../texts";

jest.mock("../weather-api", () => ({
  fetchWeatherData: jest.fn(),
}));

jest.mock("../weather-cache", () => ({
  cacheWeatherData: jest.fn(),
  getPreferredWeatherLocation: jest.fn(),
}));

jest.mock("../preload/shouldSkipWeatherPreload", () => ({
  readRawWeatherCache: jest.fn(() => null),
  shouldSkipWeatherPreload: jest.fn(() => false),
}));

const mockFetchWeatherData = weatherApi.fetchWeatherData as jest.MockedFunction<
  typeof weatherApi.fetchWeatherData
>;
const mockCacheWeatherData =
  weatherCache.cacheWeatherData as jest.MockedFunction<
    typeof weatherCache.cacheWeatherData
  >;
const mockGetPreferredWeatherLocation =
  weatherCache.getPreferredWeatherLocation as jest.MockedFunction<
    typeof weatherCache.getPreferredWeatherLocation
  >;
const mockShouldSkipWeatherPreload =
  preloadSkip.shouldSkipWeatherPreload as jest.MockedFunction<
    typeof preloadSkip.shouldSkipWeatherPreload
  >;

const TestComponent = () => {
  usePreloadWeather();
  return null;
};

describe("usePreloadWeather", () => {
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
    logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

    mockGetPreferredWeatherLocation.mockReturnValue(null);
    mockFetchWeatherData.mockResolvedValue({
      location: "東京",
      lastUpdated: "2026-02-12T00:00:00.000Z",
      forecasts: [],
      hourly: [],
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    logSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it("保存された地点が無ければ、東京の座標で天気を取得してキャッシュする", async () => {
    render(<TestComponent />);
    jest.advanceTimersByTime(1000);

    await waitFor(() => {
      expect(mockFetchWeatherData).toHaveBeenCalledWith(
        35.6762,
        139.6503,
        true,
      );
      expect(mockCacheWeatherData).toHaveBeenCalledWith(
        expect.objectContaining({ location: "東京" }),
        35.6762,
        139.6503,
      );
    });
  });

  it("保存された地点があれば、その座標で 1 回だけ取得してキャッシュする", async () => {
    mockGetPreferredWeatherLocation.mockReturnValue({
      latitude: 34.69,
      longitude: 135.5,
    });
    mockFetchWeatherData.mockResolvedValueOnce({
      location: "大阪",
      lastUpdated: "2026-02-12T00:00:00.000Z",
      forecasts: [],
      hourly: [],
    });

    render(<TestComponent />);
    jest.advanceTimersByTime(1000);

    await waitFor(() => {
      expect(mockCacheWeatherData).toHaveBeenCalledWith(
        expect.objectContaining({ location: "大阪" }),
        34.69,
        135.5,
      );
    });
    expect(mockFetchWeatherData).toHaveBeenCalledTimes(1);
    expect(mockFetchWeatherData).toHaveBeenCalledWith(34.69, 135.5, true);
  });

  it("取得に失敗したら、キャッシュも成功のログもせず警告だけを出す", async () => {
    const error = new Error("network");
    mockFetchWeatherData.mockRejectedValueOnce(error);

    render(<TestComponent />);
    jest.advanceTimersByTime(1000);

    await waitFor(() => {
      expect(warnSpy).toHaveBeenCalledWith(
        WEATHER_CONSOLE_MESSAGES.preloadFailed,
        error,
      );
    });
    expect(mockCacheWeatherData).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();
  });

  it("新鮮な時間別キャッシュがあれば外部取得しない", async () => {
    mockShouldSkipWeatherPreload.mockReturnValue(true);

    render(<TestComponent />);
    await jest.advanceTimersByTimeAsync(1000);

    expect(mockShouldSkipWeatherPreload).toHaveBeenCalled();
    expect(mockShouldSkipWeatherPreload.mock.calls[0][1]).toBe(35.6762);
    expect(mockShouldSkipWeatherPreload.mock.calls[0][2]).toBe(139.6503);
    expect(typeof mockShouldSkipWeatherPreload.mock.calls[0][3]).toBe("number");
    expect(mockFetchWeatherData).not.toHaveBeenCalled();
    expect(mockCacheWeatherData).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("1 秒たつまでは取得せず、その前にアンマウントすると後で時間が進んでも取得しない", async () => {
    const { unmount } = render(<TestComponent />);
    jest.advanceTimersByTime(999);
    expect(mockFetchWeatherData).not.toHaveBeenCalled();

    unmount();
    jest.advanceTimersByTime(1000);
    await Promise.resolve();

    expect(mockFetchWeatherData).not.toHaveBeenCalled();
  });
});
