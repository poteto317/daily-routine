import { act, renderHook, waitFor } from "@testing-library/react";

jest.mock("../page/geolocation", () => ({ getUserLocation: jest.fn() }));

import { clearWeatherCache } from "../weather-cache";
import { getUserLocation } from "../page/geolocation";
import { useWeatherPageState } from "../page/useWeatherPageState";
import { WEATHER_STATUS_MESSAGES } from "../texts";
import {
  createDailyResponse,
  mockFetch,
  resetWeatherApiMocks,
} from "./weather-api/testUtils";

const TOKYO = "35.68, 139.65";
const OSAKA = "34.69, 135.50";

const respond = (body: unknown) =>
  ({ ok: true, json: async () => body }) as Response;

/** 予報はすぐ返し、地名はテストが決めた時点で返す。戻り値は緯度ごとの地名の返し方 */
const holdLocationNames = () => {
  const resolvers = new Map<string, (name: string | null) => void>();
  mockFetch.mockImplementation((input) => {
    const url = new URL(String(input));
    if (url.hostname.includes("open-meteo")) {
      return Promise.resolve(respond(createDailyResponse(0)));
    }
    return new Promise((resolve) => {
      resolvers.set(url.searchParams.get("lat")!, (city) =>
        resolve(respond({ address: city ? { city } : {} })),
      );
    });
  });
  return async (latitude: string, name: string | null) => {
    await act(async () => {
      resolvers.get(latitude)!(name);
      await new Promise((resolve) => setTimeout(resolve));
    });
  };
};

const storedLocation = () =>
  JSON.parse(localStorage.getItem("weather_cache") ?? "null")?.location;

/** 通信・保存・画面の状態をつなげ、後から届く地名の扱いを確かめる */
describe("useWeatherPageState の地名の差し替え", () => {
  beforeEach(() => {
    localStorage.clear();
    resetWeatherApiMocks();
    (getUserLocation as jest.Mock).mockResolvedValue({
      latitude: 34.69,
      longitude: 135.5,
    });
  });

  const renderLoaded = async () => {
    const { result } = renderHook(() => useWeatherPageState());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  it("地名を待たずに予報を表示し、届いたら表示と保存の両方を替える", async () => {
    const resolveName = holdLocationNames();

    const result = await renderLoaded();
    expect(result.current.weatherData?.location).toBe(TOKYO);
    expect(result.current.weatherData?.forecasts).toHaveLength(1);
    expect(storedLocation()).toBe(TOKYO);

    await resolveName("35.68", "千代田区");
    expect(result.current.weatherData?.location).toBe("千代田区");
    expect(storedLocation()).toBe("千代田区");
  });

  it("地名が分からなければ座標のままにする", async () => {
    const resolveName = holdLocationNames();
    const result = await renderLoaded();
    const shown = result.current.weatherData;

    await resolveName("35.68", null);

    expect(result.current.weatherData).toBe(shown);
    expect(storedLocation()).toBe(TOKYO);
  });

  it("地名を待つ間に消した保存は書き戻さない", async () => {
    const resolveName = holdLocationNames();
    await renderLoaded();

    clearWeatherCache();
    await resolveName("35.68", "千代田区");

    expect(localStorage.getItem("weather_cache")).toBeNull();
  });

  it("現在地へ替えた後に前の場所の地名が届いても上書きせず、現在地の地名は入る", async () => {
    const resolveName = holdLocationNames();
    const result = await renderLoaded();
    await act(async () => {
      await result.current.handleUseCurrentLocation();
    });
    expect(result.current.weatherData?.location).toBe(OSAKA);

    await resolveName("35.68", "千代田区");
    expect(result.current.weatherData?.location).toBe(OSAKA);
    expect(storedLocation()).toBe(OSAKA);

    await resolveName("34.69", "大阪市");
    expect(result.current.weatherData?.location).toBe("大阪市");
    expect(storedLocation()).toBe("大阪市");
  });

  it("予報が時間切れなら、専用のメッセージを出す", async () => {
    mockFetch.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const result = await renderLoaded();

    expect(result.current.error).toBe(WEATHER_STATUS_MESSAGES.fetchTimeout);
    consoleError.mockRestore();
  });
});
