import * as weatherApi from "../api";

describe("weather api barrel", () => {
  it("all api utilities are defined and exported", () => {
    expect(weatherApi.fetchWeatherData).toBeDefined();
    expect(weatherApi.getWeatherDescription).toBeDefined();
    expect(weatherApi.mapWeatherCodeToType).toBeDefined();
    expect(weatherApi.getLocationName).toBeDefined();
    expect(weatherApi.getWeatherDescription("sunny")).toBe(
      "快晴です。お出かけ日和ですね！",
    );
    expect(weatherApi.mapWeatherCodeToType(0)).toBe("sunny");
  });
});

describe("weatherCode", () => {
  // 範囲の両端。範囲を縮める変異を見分ける
  it.each([
    [1, "partly-cloudy"],
    [2, "cloudy"],
    [3, "cloudy"],
    [51, "rainy"],
    [67, "rainy"],
    [71, "snowy"],
    [77, "snowy"],
    [80, "rainy"],
    [82, "rainy"],
    [85, "snowy"],
    [86, "snowy"],
    [95, "rainy"],
    [99, "rainy"],
  ] as const)("天気コード %i は %s に変換する", (code, expected) => {
    expect(weatherApi.mapWeatherCodeToType(code)).toBe(expected);
  });

  // 霧（45・48）と、範囲のすぐ外の値。範囲を広げる変異を見分ける
  it.each([45, 48, 4, 50, 68, 70, 78, 79, 83, 84, 87, 94, 100])(
    "どの範囲にも当たらない天気コード %i は partly-cloudy になる（今の値の固定）",
    (code) => {
      expect(weatherApi.mapWeatherCodeToType(code)).toBe("partly-cloudy");
    },
  );

  it("想定外の天気の説明は空文字", () => {
    expect(weatherApi.getWeatherDescription("unknown" as never)).toBe("");
  });
});
