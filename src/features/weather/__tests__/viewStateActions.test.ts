import {
  createCurrentLocationErrorState,
  createInitialWeatherPageState,
  createLocationErrorClearedState,
  createLocationWeatherStartState,
  createLocationWeatherSuccessState,
  createStoredWeatherState,
  createWeatherLoadErrorState,
  createWeatherLoadStartState,
  createWeatherLoadSuccessState,
} from "../page/viewStateActions";

describe("weather viewStateActions", () => {
  const weatherData = {
    location: "東京",
    lastUpdated: "2026-02-13T00:00:00.000Z",
    forecasts: [],
    hourly: [],
  };

  it("初期 view state を作る", () => {
    expect(createInitialWeatherPageState()).toEqual({
      weatherData: null,
      isLoading: true,
      isLocationLoading: false,
      refreshStatus: "idle",
      error: null,
      locationError: null,
      locationStatus: "",
    });
  });

  it("現在地取得開始 state を作る", () => {
    expect(createLocationWeatherStartState()).toEqual({
      error: null,
      locationError: null,
      isLocationLoading: true,
    });
  });

  it("端末の予報の state を作る", () => {
    expect(createStoredWeatherState(weatherData, false)).toEqual({
      weatherData,
      refreshStatus: "idle",
      isLoading: false,
    });
    expect(createStoredWeatherState(weatherData, true)).toEqual({
      weatherData,
      refreshStatus: "refreshing",
      isLoading: false,
    });
  });

  it("取得の開始と成功の state を作る", () => {
    expect(createWeatherLoadStartState(true)).toEqual({
      refreshStatus: "refreshing",
    });
    expect(createWeatherLoadStartState(false)).toEqual({
      isLoading: true,
      error: null,
    });
    expect(createWeatherLoadSuccessState(weatherData)).toEqual({
      weatherData,
      refreshStatus: "idle",
      error: null,
      isLoading: false,
    });
  });

  it("取得の失敗では、表示できる予報があれば残す", () => {
    expect(createWeatherLoadErrorState("fetch failed", true)).toEqual({
      refreshStatus: "failed",
    });
    expect(createWeatherLoadErrorState("fetch failed", false)).toEqual({
      error: "fetch failed",
      locationStatus: "",
      isLoading: false,
    });
  });

  it("位置取得成功と失敗 state を作る", () => {
    expect(
      createLocationWeatherSuccessState({
        weatherData,
        locationStatus: "現在地の天気を表示中",
      }),
    ).toEqual({
      weatherData,
      locationStatus: "現在地の天気を表示中",
      refreshStatus: "idle",
      isLocationLoading: false,
    });

    expect(
      createCurrentLocationErrorState("位置情報の取得に失敗しました"),
    ).toEqual({
      locationStatus: "",
      locationError: "位置情報の取得に失敗しました",
      isLocationLoading: false,
    });
  });

  it("エラー解消 state を作る", () => {
    expect(createLocationErrorClearedState()).toEqual({
      locationError: null,
    });
  });
});
