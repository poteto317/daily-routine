import type { WeatherData } from "../api";
import { WEATHER_STATUS_MESSAGES } from "../texts";
import {
  getWeatherErrorMessage,
  loadCurrentLocationWeather,
  loadInitialWeatherState,
  loadWeatherByCoordinates,
} from "../page/pageStateActions";

describe("weather pageStateActions", () => {
  const weatherData: WeatherData = {
    location: "東京",
    lastUpdated: "2026-02-13T00:00:00.000Z",
    forecasts: [],
    hourly: [],
  };

  const loadedWeather = { weatherData, lateWeatherData: null };

  const load = (lateLocation: Promise<string> | null) => {
    const actions = {
      fetchWeatherDataInStages: jest
        .fn()
        .mockResolvedValue({ weatherData, lateLocation }),
      cacheWeatherData: jest.fn(),
      updateCachedWeatherLocation: jest.fn(),
    };
    return {
      actions,
      loaded: loadWeatherByCoordinates({
        latitude: 35,
        longitude: 139,
        ...actions,
      }),
    };
  };

  it("地名も決まっていれば、予報を保存してそのまま返す", async () => {
    const { actions, loaded } = load(null);

    await expect(loaded).resolves.toEqual({
      weatherData,
      lateWeatherData: null,
    });
    expect(actions.fetchWeatherDataInStages).toHaveBeenCalledWith(
      35,
      139,
      true,
    );
    expect(actions.cacheWeatherData).toHaveBeenCalledWith(weatherData, 35, 139);
  });

  it("地名を待たずに予報を保存して返し、地名が決まったら保存も替える", async () => {
    let resolveLocation: (name: string) => void = () => {};
    const { actions, loaded } = load(
      new Promise((resolve) => (resolveLocation = resolve)),
    );

    const { lateWeatherData } = await loaded;
    expect(actions.cacheWeatherData).toHaveBeenCalledWith(weatherData, 35, 139);
    expect(actions.updateCachedWeatherLocation).not.toHaveBeenCalled();

    resolveLocation("千代田区");
    await expect(lateWeatherData).resolves.toEqual({
      ...weatherData,
      location: "千代田区",
    });
    expect(actions.updateCachedWeatherLocation).toHaveBeenCalledWith(
      weatherData,
      35,
      139,
      "千代田区",
    );
  });

  it("後から来た地名が表示中と同じなら、保存も表示も替えない", async () => {
    const { actions, loaded } = load(Promise.resolve(weatherData.location));

    const { lateWeatherData } = await loaded;

    await expect(lateWeatherData).resolves.toBeNull();
    expect(actions.updateCachedWeatherLocation).not.toHaveBeenCalled();
  });

  it("初期ロードでキャッシュがあればそれを使う", async () => {
    const loadWeather = jest.fn();
    const cached = { ...weatherData, location: "cached" };

    await expect(
      loadInitialWeatherState({
        preferredLocation: null,
        getCachedWeatherData: jest.fn(() => cached),
        loadWeatherByCoordinates: loadWeather,
      }),
    ).resolves.toEqual({
      weatherData: cached,
      lateWeatherData: null,
      locationStatus: "",
      fromCache: true,
    });
    expect(loadWeather).not.toHaveBeenCalled();
  });

  it("初期ロードでキャッシュがなければ取得する", async () => {
    const loadWeather = jest.fn().mockResolvedValue(loadedWeather);

    await expect(
      loadInitialWeatherState({
        preferredLocation: { latitude: 34, longitude: 135 },
        getCachedWeatherData: jest.fn(() => null),
        loadWeatherByCoordinates: loadWeather,
      }),
    ).resolves.toEqual({
      ...loadedWeather,
      locationStatus: "現在地の天気を表示中",
      fromCache: false,
    });
    expect(loadWeather).toHaveBeenCalledWith(34, 135);
  });

  it("希望地点がなければ東京の座標で取得する", async () => {
    const loadWeather = jest.fn().mockResolvedValue(loadedWeather);

    await expect(
      loadInitialWeatherState({
        preferredLocation: null,
        getCachedWeatherData: jest.fn(() => null),
        loadWeatherByCoordinates: loadWeather,
      }),
    ).resolves.toEqual({
      ...loadedWeather,
      locationStatus: "東京の天気を表示中",
      fromCache: false,
    });
    expect(loadWeather).toHaveBeenCalledWith(35.6762, 139.6503);
  });

  it("現在地使用で保存して取得する", async () => {
    const savePreferred = jest.fn();
    const loadWeather = jest.fn().mockResolvedValue(loadedWeather);

    await expect(
      loadCurrentLocationWeather({
        getUserLocation: jest
          .fn()
          .mockResolvedValue({ latitude: 34, longitude: 135 }),
        setLocationStatus: jest.fn(),
        savePreferredWeatherLocation: savePreferred,
        loadWeatherByCoordinates: loadWeather,
      }),
    ).resolves.toEqual({
      ...loadedWeather,
      locationStatus: "現在地の天気を表示中",
    });
    expect(savePreferred).toHaveBeenCalledWith(34, 135);
    expect(loadWeather).toHaveBeenCalledWith(34, 135);
  });

  it("エラーメッセージを解決する", () => {
    expect(getWeatherErrorMessage(new Error("fail"))).toBe("fail");
    expect(getWeatherErrorMessage("x")).toBe(
      WEATHER_STATUS_MESSAGES.fetchError,
    );
  });
});
