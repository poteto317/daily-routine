import React from "react";
import { render, waitFor } from "@testing-library/react";
import { usePreloadWeather } from "../usePreloadWeather";
import * as weatherApi from "../weather-api";
import * as weatherCache from "../weather-cache";
import * as preloadSkip from "../preload/shouldSkipWeatherPreload";
import { WEATHER_CONSOLE_MESSAGES } from "../texts";
import { createWeatherPageLoadAction } from "../page/weatherPageLoadAction";

jest.mock("../weather-api", () => ({
  fetchWeatherDataInStages: jest.fn(),
}));

jest.mock("../weather-cache", () => ({
  cacheWeatherData: jest.fn(),
  getPreferredWeatherLocation: jest.fn(),
  updateCachedWeatherLocation: jest.fn(),
}));

jest.mock("../preload/shouldSkipWeatherPreload", () => ({
  readRawWeatherCache: jest.fn(() => null),
  shouldSkipWeatherPreload: jest.fn(() => false),
}));

const mockFetchWeatherDataInStages =
  weatherApi.fetchWeatherDataInStages as jest.MockedFunction<
    typeof weatherApi.fetchWeatherDataInStages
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

const stagedWeather = (
  location: string,
  lateLocation: Promise<string> | null = null,
) => ({
  weatherData: {
    location,
    lastUpdated: "2026-02-12T00:00:00.000Z",
    forecasts: [],
    hourly: [],
  },
  lateLocation,
});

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
    mockFetchWeatherDataInStages.mockResolvedValue(stagedWeather("東京"));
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
      expect(mockFetchWeatherDataInStages).toHaveBeenCalledWith(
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
    mockFetchWeatherDataInStages.mockResolvedValueOnce(stagedWeather("大阪"));

    render(<TestComponent />);
    jest.advanceTimersByTime(1000);

    await waitFor(() => {
      expect(mockCacheWeatherData).toHaveBeenCalledWith(
        expect.objectContaining({ location: "大阪" }),
        34.69,
        135.5,
      );
    });
    expect(mockFetchWeatherDataInStages).toHaveBeenCalledTimes(1);
    expect(mockFetchWeatherDataInStages).toHaveBeenCalledWith(
      34.69,
      135.5,
      true,
    );
  });

  it("地名を待たずに保存する", async () => {
    mockFetchWeatherDataInStages.mockResolvedValue(
      stagedWeather("35.68, 139.65", new Promise(() => {})),
    );

    render(<TestComponent />);
    await jest.advanceTimersByTimeAsync(1000);

    expect(mockCacheWeatherData).toHaveBeenCalledTimes(1);
  });

  it("取得の間に場所がリセットされたら、保存しない", async () => {
    mockGetPreferredWeatherLocation.mockReturnValueOnce({
      latitude: 34.69,
      longitude: 135.5,
    });

    render(<TestComponent />);
    await jest.advanceTimersByTimeAsync(1000);

    expect(mockFetchWeatherDataInStages).toHaveBeenCalledWith(
      34.69,
      135.5,
      true,
    );
    expect(mockCacheWeatherData).not.toHaveBeenCalled();
  });

  it("取得に失敗したら、キャッシュも成功のログもせず警告だけを出す", async () => {
    const error = new Error("network");
    mockFetchWeatherDataInStages.mockRejectedValueOnce(error);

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
    expect(mockFetchWeatherDataInStages).not.toHaveBeenCalled();
    expect(mockCacheWeatherData).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("1 秒たつまでは取得せず、その前にアンマウントすると後で時間が進んでも取得しない", async () => {
    const { unmount } = render(<TestComponent />);
    jest.advanceTimersByTime(999);
    expect(mockFetchWeatherDataInStages).not.toHaveBeenCalled();

    unmount();
    jest.advanceTimersByTime(1000);
    await Promise.resolve();

    expect(mockFetchWeatherDataInStages).not.toHaveBeenCalled();
  });

  it("先読みの取得中に天気画面が同じ場所を取得しても、通信は 1 回にまとまる", async () => {
    let resolveFetch: (
      value: ReturnType<typeof stagedWeather>,
    ) => void = () => {};
    mockFetchWeatherDataInStages.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    render(<TestComponent />);
    await jest.advanceTimersByTimeAsync(1000);
    expect(mockFetchWeatherDataInStages).toHaveBeenCalledTimes(1);

    const pageLoad = createWeatherPageLoadAction()(35.6762, 139.6503);
    resolveFetch(stagedWeather("東京"));

    await expect(pageLoad).resolves.toEqual({
      weatherData: stagedWeather("東京").weatherData,
      lateWeatherData: null,
    });
    expect(mockFetchWeatherDataInStages).toHaveBeenCalledTimes(1);
  });
});
