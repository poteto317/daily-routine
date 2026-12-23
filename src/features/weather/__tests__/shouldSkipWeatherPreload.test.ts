/** @jest-environment node */
import {
  LOCATION_DIFF_THRESHOLD,
  WEATHER_CACHE_DURATION,
} from "../cache/constants";
import {
  readRawWeatherCache,
  shouldSkipWeatherPreload,
} from "../preload/shouldSkipWeatherPreload";

type RawWeatherCache = NonNullable<ReturnType<typeof readRawWeatherCache>>;

const base = (over: Partial<RawWeatherCache> = {}): RawWeatherCache => ({
  latitude: 35.6762,
  longitude: 139.6503,
  timestamp: 1_000_000,
  hourly: [{ hour: "09:00" }],
  ...over,
});

describe("shouldSkipWeatherPreload", () => {
  const now = 1_000_000 + WEATHER_CACHE_DURATION / 2;

  it("新鮮な時間別キャッシュならスキップする", () => {
    expect(
      shouldSkipWeatherPreload(base(), 35.6762, 139.6503, now),
    ).toBe(true);
  });

  it("timestamp 欠落・非数はスキップしない", () => {
    expect(
      shouldSkipWeatherPreload(base({ timestamp: undefined }), 35.6762, 139.6503, now),
    ).toBe(false);
    expect(
      shouldSkipWeatherPreload(base({ timestamp: Number.NaN }), 35.6762, 139.6503, now),
    ).toBe(false);
  });

  it("未来の時刻はスキップしない", () => {
    expect(
      shouldSkipWeatherPreload(
        base({ timestamp: now + 1 }),
        35.6762,
        139.6503,
        now,
      ),
    ).toBe(false);
  });

  it("期限ちょうどはスキップ、+1ms はしない", () => {
    const ts = 1_000_000;
    expect(
      shouldSkipWeatherPreload(
        base({ timestamp: ts }),
        35.6762,
        139.6503,
        ts + WEATHER_CACHE_DURATION,
      ),
    ).toBe(true);
    expect(
      shouldSkipWeatherPreload(
        base({ timestamp: ts }),
        35.6762,
        139.6503,
        ts + WEATHER_CACHE_DURATION + 1,
      ),
    ).toBe(false);
  });

  it("地点差 0.5 ちょうどは HIT、超えはミス（緯度・経度）", () => {
    expect(
      shouldSkipWeatherPreload(
        base({ latitude: 35.6762 }),
        35.6762 + LOCATION_DIFF_THRESHOLD,
        139.6503,
        now,
      ),
    ).toBe(true);
    expect(
      shouldSkipWeatherPreload(
        base({ latitude: 35.6762 }),
        35.6762 + LOCATION_DIFF_THRESHOLD + 0.0001,
        139.6503,
        now,
      ),
    ).toBe(false);
    expect(
      shouldSkipWeatherPreload(
        base({ longitude: 139.6503 }),
        35.6762,
        139.6503 + LOCATION_DIFF_THRESHOLD,
        now,
      ),
    ).toBe(true);
    expect(
      shouldSkipWeatherPreload(
        base({ longitude: 139.6503 }),
        35.6762,
        139.6503 + LOCATION_DIFF_THRESHOLD + 0.0001,
        now,
      ),
    ).toBe(false);
  });

  it("キャッシュの緯度経度が非 number ならスキップしない", () => {
    expect(
      shouldSkipWeatherPreload(
        base({ latitude: "35.6762" }),
        35.6762,
        139.6503,
        now,
      ),
    ).toBe(false);
    expect(
      shouldSkipWeatherPreload(
        base({ longitude: undefined }),
        35.6762,
        139.6503,
        now,
      ),
    ).toBe(false);
  });

  it("hourly が非配列・空・欠落ならスキップしない", () => {
    expect(
      shouldSkipWeatherPreload(base({ hourly: "x" }), 35.6762, 139.6503, now),
    ).toBe(false);
    expect(
      shouldSkipWeatherPreload(base({ hourly: [] }), 35.6762, 139.6503, now),
    ).toBe(false);
    expect(
      shouldSkipWeatherPreload(base({ hourly: undefined }), 35.6762, 139.6503, now),
    ).toBe(false);
  });

  it("null キャッシュはスキップしない", () => {
    expect(shouldSkipWeatherPreload(null, 35.6762, 139.6503, now)).toBe(false);
  });
});

describe("readRawWeatherCache", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });
  });

  it("壊れた JSON や非オブジェクトは null（throw しない）", () => {
    store.set("weather_cache", "{broken");
    expect(readRawWeatherCache()).toBeNull();
    store.set("weather_cache", "null");
    expect(readRawWeatherCache()).toBeNull();
  });

  it("有効な weather_cache からオブジェクトを返す", () => {
    store.set(
      "weather_cache",
      JSON.stringify({
        latitude: 35.6762,
        longitude: 139.6503,
        timestamp: 1,
        hourly: [{ hour: "09:00" }],
      }),
    );
    expect(readRawWeatherCache()).toEqual(
      expect.objectContaining({
        latitude: 35.6762,
        hourly: [{ hour: "09:00" }],
      }),
    );
  });
});
