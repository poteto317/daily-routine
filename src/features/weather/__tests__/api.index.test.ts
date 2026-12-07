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
  it.each([
    [85, "snowy"],
    [86, "snowy"],
  ] as const)("天気コード %i は %s に変換する", (code, expected) => {
    expect(weatherApi.mapWeatherCodeToType(code)).toBe(expected);
  });
});
