import {
  getHourlyForecastsForDate,
  resolveSelectedForecastDate,
} from "../page/hourlySelection";

describe("hourlySelection", () => {
  it("指定日の予報も入力順に24件で打ち切る", () => {
    const hourly = Array.from({ length: 25 }, (_, i) => ({
      time: "2026-02-10T15:00:00Z",
      weather: "sunny" as const,
      temperature: 25 - i,
      precipitation: 0,
      humidity: 40,
      windSpeed: 2,
    }));
    expect(
      getHourlyForecastsForDate(
        hourly,
        "2026-02-11",
        new Date("2026-02-10T14:59:59Z"),
      ),
    ).toEqual(hourly.slice(0, 24));
  });

  it("選んだ日が無ければ hourly を返さない", () => {
    expect(
      getHourlyForecastsForDate([], null, new Date("2026-02-10T10:00:00.000Z")),
    ).toEqual([]);
  });

  it("today が含まれていればそれを初期選択する", () => {
    expect(
      resolveSelectedForecastDate(
        ["2026-02-09", "2026-02-10"],
        null,
        "2026-02-10",
      ),
    ).toBe("2026-02-10");
  });

  it("today がなければ先頭日付を返す", () => {
    expect(
      resolveSelectedForecastDate(
        ["2026-02-09", "2026-02-10"],
        null,
        "2026-02-08",
      ),
    ).toBe("2026-02-09");
  });

  it("日付が無ければ初期選択は null", () => {
    expect(resolveSelectedForecastDate([], null, "2026-02-10")).toBeNull();
  });

  it("resolveSelectedForecastDate は有効な選択日付を優先する", () => {
    expect(
      resolveSelectedForecastDate(
        ["2026-02-09", "2026-02-10"],
        "2026-02-10",
        "2026-02-09",
      ),
    ).toBe("2026-02-10");
  });

  it("resolveSelectedForecastDate は無効な選択日付ならデフォルトへ戻す", () => {
    expect(
      resolveSelectedForecastDate(
        ["2026-02-09", "2026-02-10"],
        "2026-02-11",
        "2026-02-09",
      ),
    ).toBe("2026-02-09");
  });

  it("今日以外を選んだ場合は選択日付の hourly だけを返す", () => {
    expect(
      getHourlyForecastsForDate(
        [
          {
            time: "2026-02-09T00:00:00.000Z",
            weather: "sunny",
            temperature: 10,
            precipitation: 0,
            humidity: 40,
            windSpeed: 2,
          },
          {
            time: "2026-02-10T00:00:00.000Z",
            weather: "cloudy",
            temperature: 8,
            precipitation: 20,
            humidity: 50,
            windSpeed: 3,
          },
        ],
        "2026-02-09",
        new Date("2026-02-10T10:00:00.000Z"),
      ),
    ).toEqual([
      {
        time: "2026-02-09T00:00:00.000Z",
        weather: "sunny",
        temperature: 10,
        precipitation: 0,
        humidity: 40,
        windSpeed: 2,
      },
    ]);
  });

  it("今日を選択した場合は現在時刻以降を24件まで返す", () => {
    const hourly = Array.from({ length: 30 }, (_, index) => ({
      time: new Date(
        Date.parse("2026-02-10T00:00:00.000Z") + index * 60 * 60 * 1000,
      ).toISOString(),
      weather: "sunny" as const,
      temperature: 10,
      precipitation: 0,
      humidity: 40,
      windSpeed: 2,
    }));

    const result = getHourlyForecastsForDate(
      hourly,
      "2026-02-10",
      new Date("2026-02-10T10:00:00.000Z"),
    );

    expect(result).toHaveLength(20);
    expect(result[0]?.time).toBe("2026-02-10T10:00:00.000Z");
  });

  // now は UTC では 2026-02-10、JST では 2026-02-11 01:00。予報は JST 2026-02-11 00:00 から 48 件
  it("JST の今日を選び now が UTC では前日のとき、now から 24 件を翌日分まで返す", () => {
    const hour = 60 * 60 * 1000;
    const start = Date.parse("2026-02-10T15:00:00.000Z");
    const hourly = Array.from({ length: 48 }, (_, index) => ({
      time: new Date(start + index * hour).toISOString(),
      weather: "sunny" as const,
      temperature: 10,
      precipitation: 0,
      humidity: 40,
      windSpeed: 2,
    }));

    const times = getHourlyForecastsForDate(
      hourly,
      "2026-02-11",
      new Date("2026-02-10T16:00:00.000Z"),
    ).map(({ time }) => time);

    // 先頭は now ちょうど、最後は JST 2026-02-12 00:00（翌日分）
    expect(times).toEqual([
      "2026-02-10T16:00:00.000Z",
      "2026-02-10T17:00:00.000Z",
      "2026-02-10T18:00:00.000Z",
      "2026-02-10T19:00:00.000Z",
      "2026-02-10T20:00:00.000Z",
      "2026-02-10T21:00:00.000Z",
      "2026-02-10T22:00:00.000Z",
      "2026-02-10T23:00:00.000Z",
      "2026-02-11T00:00:00.000Z",
      "2026-02-11T01:00:00.000Z",
      "2026-02-11T02:00:00.000Z",
      "2026-02-11T03:00:00.000Z",
      "2026-02-11T04:00:00.000Z",
      "2026-02-11T05:00:00.000Z",
      "2026-02-11T06:00:00.000Z",
      "2026-02-11T07:00:00.000Z",
      "2026-02-11T08:00:00.000Z",
      "2026-02-11T09:00:00.000Z",
      "2026-02-11T10:00:00.000Z",
      "2026-02-11T11:00:00.000Z",
      "2026-02-11T12:00:00.000Z",
      "2026-02-11T13:00:00.000Z",
      "2026-02-11T14:00:00.000Z",
      "2026-02-11T15:00:00.000Z",
    ]);
  });

  it("今日以外を選択した場合はその日付のデータだけを返す", () => {
    const result = getHourlyForecastsForDate(
      [
        {
          time: "2026-02-10T14:00:00.000Z",
          weather: "sunny",
          temperature: 10,
          precipitation: 0,
          humidity: 40,
          windSpeed: 2,
        },
        {
          time: "2026-02-11T00:00:00.000Z",
          weather: "cloudy",
          temperature: 8,
          precipitation: 20,
          humidity: 50,
          windSpeed: 3,
        },
      ],
      "2026-02-11",
      new Date("2026-02-10T10:00:00.000Z"),
    );

    expect(result).toEqual([
      {
        time: "2026-02-11T00:00:00.000Z",
        weather: "cloudy",
        temperature: 8,
        precipitation: 20,
        humidity: 50,
        windSpeed: 3,
      },
    ]);
  });

  it("getHourlyForecastsForDate は入力不足なら空配列を返す", () => {
    expect(getHourlyForecastsForDate(undefined, "2026-02-10")).toEqual([]);
    expect(getHourlyForecastsForDate([], null)).toEqual([]);
  });
});
