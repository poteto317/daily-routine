import {
  cacheWeatherData,
  clearPreferredWeatherLocation,
  clearWeatherCache,
  getCachedWeatherData,
  getPreferredWeatherLocation,
  savePreferredWeatherLocation,
  updateCachedWeatherLocation,
} from "../cache/core";
import {
  WEATHER_CACHE_DURATION,
  WEATHER_CACHE_KEY,
  WEATHER_PREFERRED_LOCATION_KEY,
  WEATHER_STALE_LIMIT,
} from "../cache/constants";
import type { WeatherData } from "../api";

const NOW = new Date("2026-03-07T03:00:00+09:00");

const data = {
  location: "東京",
  lastUpdated: "2026-03-07T02:50:00+09:00",
  forecasts: [{ date: "2026-03-07" }],
  hourly: [],
} as unknown as WeatherData;

const putCache = (overrides: Record<string, unknown>) => {
  localStorage.setItem(
    WEATHER_CACHE_KEY,
    JSON.stringify({
      ...data,
      latitude: 35.68,
      longitude: 139.76,
      timestamp: NOW.getTime(),
      ...overrides,
    }),
  );
};

describe("weather cache core", () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    localStorage.clear();
    jest.useFakeTimers().setSystemTime(NOW);
    warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  describe("updateCachedWeatherLocation", () => {
    const stored = () => JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY)!);

    it("同じ予報なら地名だけを替え、保存時刻は変えない", () => {
      putCache({ timestamp: NOW.getTime() - 1000 });
      const before = stored();

      updateCachedWeatherLocation(data, 35.68, 139.76, "千代田区");

      expect(stored()).toEqual({ ...before, location: "千代田区" });
    });

    it.each([
      ["緯度", { latitude: 34 }],
      ["経度", { longitude: 135 }],
      ["取得時刻", { lastUpdated: "2026-03-07T02:55:00+09:00" }],
    ])("%sが違う予報は変えない", (_name, overrides) => {
      putCache(overrides);

      updateCachedWeatherLocation(data, 35.68, 139.76, "千代田区");

      expect(stored().location).toBe("東京");
    });

    it("保存が消えていれば書き戻さない", () => {
      updateCachedWeatherLocation(data, 35.68, 139.76, "千代田区");

      expect(localStorage.getItem(WEATHER_CACHE_KEY)).toBeNull();
    });

    it("読めない保存でも例外にせず、そのまま残す", () => {
      localStorage.setItem(WEATHER_CACHE_KEY, "{");

      updateCachedWeatherLocation(data, 35.68, 139.76, "千代田区");

      expect(localStorage.getItem(WEATHER_CACHE_KEY)).toBe("{");
      expect(warn).toHaveBeenCalled();
    });
  });

  describe("cacheWeatherData / getCachedWeatherData", () => {
    const stored = (overrides: object = {}) => ({
      weatherData: data,
      latitude: 35.68,
      longitude: 139.76,
      isStale: false,
      ...overrides,
    });

    it("保存した天気を保存した座標と一緒に読み戻せる", () => {
      cacheWeatherData(data, 35.68, 139.76);

      expect(getCachedWeatherData(35.68, 139.76)).toEqual(stored());
      expect(
        JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY)!),
      ).toMatchObject({
        latitude: 35.68,
        longitude: 139.76,
        timestamp: NOW.getTime(),
      });
    });

    it("キャッシュが無ければ null", () => {
      expect(getCachedWeatherData(35.68, 139.76)).toBeNull();
    });

    it.each([
      ["30 分ちょうど", WEATHER_CACHE_DURATION, false],
      ["30 分を過ぎた", WEATHER_CACHE_DURATION + 1, true],
      ["12 時間ちょうど", WEATHER_STALE_LIMIT, true],
    ])("%s予報は返す", (_name, elapsed, isStale) => {
      cacheWeatherData(data, 35.68, 139.76);
      jest.setSystemTime(NOW.getTime() + elapsed);

      expect(getCachedWeatherData(35.68, 139.76)).toEqual(stored({ isStale }));
    });

    it("12 時間を過ぎた予報は返さないが、消しもしない", () => {
      cacheWeatherData(data, 35.68, 139.76);
      jest.setSystemTime(NOW.getTime() + WEATHER_STALE_LIMIT + 1);

      expect(getCachedWeatherData(35.68, 139.76)).toBeNull();
      expect(localStorage.getItem(WEATHER_CACHE_KEY)).not.toBeNull();
    });

    it.each([
      ["未来", NOW.getTime() + 1],
      ["欠落", undefined],
      ["文字列", String(NOW.getTime())],
    ])("保存時刻が%sの予報は返さない", (_name, timestamp) => {
      putCache({ timestamp });

      expect(getCachedWeatherData(35.68, 139.76)).toBeNull();
    });

    it("日別が 1 件も無い予報は返さない", () => {
      putCache({ forecasts: [] });

      expect(getCachedWeatherData(35.68, 139.76)).toBeNull();
    });

    it.each(["latitude", "longitude", "forecasts"])(
      "%sが欠けた予報は返さない",
      (key) => {
        putCache({ [key]: undefined });

        expect(getCachedWeatherData(35.68, 139.76)).toBeNull();
      },
    );

    describe("日付をまたいだとき", () => {
      const days = ["2026-03-06", "2026-03-07"].map((date) => ({ date }));
      const hours = ["2026-03-06T23:00", "2026-03-07T00:00"].map((time) => ({
        time,
      }));
      // JST の 0 時の 5 分前と 5 分後
      const before = Date.parse("2026-03-06T14:55:00Z");
      const after = Date.parse("2026-03-06T15:05:00Z");

      it("30 分以内でも、今日より前の日を日別と時間別から除く", () => {
        putCache({ timestamp: before, forecasts: days, hourly: hours });
        jest.setSystemTime(after);

        const result = getCachedWeatherData(35.68, 139.76);

        expect(result?.isStale).toBe(false);
        expect(result?.weatherData.forecasts).toEqual([days[1]]);
        expect(result?.weatherData.hourly).toEqual([hours[1]]);
      });

      it("またいでいなければ、地点の日付が JST の今日より前でも除かない", () => {
        putCache({ timestamp: after, forecasts: days, hourly: hours });
        jest.setSystemTime(after + 1000);

        expect(
          getCachedWeatherData(35.68, 139.76)?.weatherData.forecasts,
        ).toEqual(days);
      });

      it("残る日が無ければ返さない", () => {
        putCache({ timestamp: before, forecasts: [days[0]] });
        jest.setSystemTime(after);

        expect(getCachedWeatherData(35.68, 139.76)).toBeNull();
      });
    });

    it("位置が閾値以内なら返し、緯度・経度どちらかが超えると null（削除はしない）", () => {
      putCache({});

      // 座標は、指定した物ではなく保存した物を返す
      expect(getCachedWeatherData(35.68 + 0.5, 139.76 - 0.5)).toEqual(stored());
      expect(getCachedWeatherData(35.68 + 0.51, 139.76)).toBeNull();
      expect(getCachedWeatherData(35.68, 139.76 - 0.51)).toBeNull();
      expect(localStorage.getItem(WEATHER_CACHE_KEY)).not.toBeNull();
    });

    it("壊れた JSON は警告して null", () => {
      localStorage.setItem(WEATHER_CACHE_KEY, "{broken");

      expect(getCachedWeatherData(35.68, 139.76)).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it("JSON が null のときは警告して null", () => {
      localStorage.setItem(WEATHER_CACHE_KEY, "null");

      expect(getCachedWeatherData(35.68, 139.76)).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it("読み取りの例外は警告して null", () => {
      jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new Error("denied");
      });

      expect(getCachedWeatherData(35.68, 139.76)).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it("保存の例外は警告するだけで投げない", () => {
      jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("quota");
      });

      expect(() => cacheWeatherData(data, 1, 2)).not.toThrow();
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });

  describe("clearWeatherCache", () => {
    it("キャッシュを削除する", () => {
      cacheWeatherData(data, 1, 2);

      clearWeatherCache();

      expect(localStorage.getItem(WEATHER_CACHE_KEY)).toBeNull();
    });

    it("削除の例外は警告するだけで投げない", () => {
      jest.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
        throw new Error("denied");
      });

      expect(() => clearWeatherCache()).not.toThrow();
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });

  describe("preferred location", () => {
    it("保存した位置を読み戻せる", () => {
      savePreferredWeatherLocation(35.1, 139.2);

      expect(getPreferredWeatherLocation()).toEqual({
        latitude: 35.1,
        longitude: 139.2,
      });
    });

    it("未保存なら null", () => {
      expect(getPreferredWeatherLocation()).toBeNull();
    });

    it("数値でない・欠けた形は削除して null", () => {
      localStorage.setItem(
        WEATHER_PREFERRED_LOCATION_KEY,
        JSON.stringify({ latitude: "35", longitude: 139 }),
      );
      expect(getPreferredWeatherLocation()).toBeNull();
      expect(localStorage.getItem(WEATHER_PREFERRED_LOCATION_KEY)).toBeNull();

      localStorage.setItem(
        WEATHER_PREFERRED_LOCATION_KEY,
        JSON.stringify({ latitude: 35 }),
      );
      expect(getPreferredWeatherLocation()).toBeNull();
      expect(localStorage.getItem(WEATHER_PREFERRED_LOCATION_KEY)).toBeNull();
    });

    it("余計なフィールドは落として返す", () => {
      localStorage.setItem(
        WEATHER_PREFERRED_LOCATION_KEY,
        JSON.stringify({ latitude: 1, longitude: 2, extra: "x" }),
      );

      expect(getPreferredWeatherLocation()).toEqual({
        latitude: 1,
        longitude: 2,
      });
    });

    it("壊れた JSON は警告して null", () => {
      localStorage.setItem(WEATHER_PREFERRED_LOCATION_KEY, "{broken");

      expect(getPreferredWeatherLocation()).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it("JSON が null のときは警告して null", () => {
      localStorage.setItem(WEATHER_PREFERRED_LOCATION_KEY, "null");

      expect(getPreferredWeatherLocation()).toBeNull();
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it("保存の例外は警告するだけで投げない", () => {
      jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("quota");
      });

      expect(() => savePreferredWeatherLocation(1, 2)).not.toThrow();
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it("削除でき、削除の例外は警告するだけで投げない", () => {
      savePreferredWeatherLocation(1, 2);
      clearPreferredWeatherLocation();
      expect(localStorage.getItem(WEATHER_PREFERRED_LOCATION_KEY)).toBeNull();

      jest.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
        throw new Error("denied");
      });
      expect(() => clearPreferredWeatherLocation()).not.toThrow();
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });
});
