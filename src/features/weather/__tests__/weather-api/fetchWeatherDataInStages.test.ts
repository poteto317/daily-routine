import { fetchWeatherData, fetchWeatherDataInStages } from "../../api";
import { writeCachedLocationName } from "../../api/locationNameCache";
import { WEATHER_STATUS_MESSAGES } from "../../texts";
import {
  createDailyResponse,
  mockFetch,
  resetWeatherApiMocks,
} from "./testUtils";

const LAT = 35.6762;
const LON = 139.6503;
const COORDINATES = "35.68, 139.65";

type Settle = (response: Response) => void;

/** 予報と地名の応答を、テストが好きな順で返せるようにする */
const holdResponses = () => {
  const settle: { forecast?: Settle; place?: Settle } = {};
  mockFetch.mockImplementation(
    (url) =>
      new Promise<Response>((resolve) => {
        settle[String(url).includes("open-meteo") ? "forecast" : "place"] =
          resolve;
      }),
  );
  return settle;
};

const respond = (body: unknown) =>
  ({ ok: true, json: async () => body }) as Response;

const timeoutError = () => new DOMException("timed out", "TimeoutError");

describe("fetchWeatherDataInStages", () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    resetWeatherApiMocks();
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    consoleErrorSpy.mockRestore();
  });

  it("予報の応答が届く前に、地名の要求を始める", () => {
    const settle = holdResponses();

    void fetchWeatherDataInStages(LAT, LON, true);

    expect(settle.forecast).toBeDefined();
    expect(settle.place).toBeDefined();
  });

  it("地名がまだなら座標の表示で予報を返し、地名は後から渡す", async () => {
    const settle = holdResponses();
    const pending = fetchWeatherDataInStages(LAT, LON, true);
    settle.forecast!(respond(createDailyResponse(0)));

    const { weatherData, lateLocation } = await pending;

    expect(weatherData.location).toBe(COORDINATES);
    expect(weatherData.forecasts).toHaveLength(1);
    settle.place!(respond({ address: { city: "千代田区" } }));
    await expect(lateLocation).resolves.toBe("千代田区");
  });

  it("地名が先に決まっていれば、その地名で返す", async () => {
    const settle = holdResponses();
    const pending = fetchWeatherDataInStages(LAT, LON, true);
    settle.place!(respond({ address: { city: "千代田区" } }));
    await new Promise((resolve) => setTimeout(resolve));
    settle.forecast!(respond(createDailyResponse(0)));

    const { weatherData, lateLocation } = await pending;

    expect(weatherData.location).toBe("千代田区");
    expect(lateLocation).toBeNull();
  });

  it("地名の保存があれば、地名を要求せず最初からその地名で返す", async () => {
    writeCachedLocationName(LAT, LON, "千代田区");
    mockFetch.mockResolvedValue(respond(createDailyResponse(0)));

    const { weatherData, lateLocation } = await fetchWeatherDataInStages(
      LAT,
      LON,
      true,
    );

    expect(weatherData.location).toBe("千代田区");
    expect(lateLocation).toBeNull();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("fetchWeatherData は地名が決まるまで待って返す", async () => {
    const settle = holdResponses();
    const pending = fetchWeatherData(LAT, LON, true);
    settle.forecast!(respond(createDailyResponse(0)));
    await new Promise((resolve) => setTimeout(resolve));
    settle.place!(respond({ address: { city: "千代田区" } }));

    await expect(pending).resolves.toMatchObject({ location: "千代田区" });
  });

  it.each([
    ["fetchWeatherDataInStages", fetchWeatherDataInStages],
    ["fetchWeatherData", fetchWeatherData],
  ])(
    "%s は、予報が失敗したら地名を待たずにすぐ拒否する",
    async (_name, fetchData) => {
      const settle = holdResponses();
      const pending = fetchData(LAT, LON, true);
      settle.forecast!({ ok: false, status: 500 } as Response);

      await expect(pending).rejects.toThrow("天気データの取得に失敗しました");
    },
  );

  it("要求ごとに、予報は 10 秒、地名は 3 秒の新しい signal を渡す", async () => {
    const timeout = jest.spyOn(AbortSignal, "timeout");
    mockFetch.mockResolvedValue(respond(createDailyResponse(0)));

    await fetchWeatherData(LAT, LON);
    await fetchWeatherData(LAT, LON);

    expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([
      10_000, 3_000, 10_000, 3_000,
    ]);
    const signals = mockFetch.mock.calls.map(([, init]) => init?.signal);
    expect(new Set(signals).size).toBe(4);
    expect(signals).toEqual(timeout.mock.results.map(({ value }) => value));
  });

  it.each([
    [
      "AbortError での拒否",
      () => Promise.reject(new DOMException("aborted", "AbortError")),
    ],
    ["応答を待つ間の拒否", () => Promise.reject(timeoutError())],
    [
      "本文を読む間の拒否",
      async () =>
        ({
          ok: true,
          json: () => Promise.reject(timeoutError()),
        }) as unknown as Response,
    ],
  ])("時間切れ（%s）の予報は専用のエラーにする", async (_name, forecast) => {
    mockFetch.mockImplementation((url) =>
      String(url).includes("open-meteo")
        ? forecast()
        : Promise.resolve(respond({ address: {} })),
    );

    await expect(fetchWeatherDataInStages(LAT, LON, true)).rejects.toThrow(
      WEATHER_STATUS_MESSAGES.fetchTimeout,
    );
  });

  it.each([
    ["応答を待つ間の拒否", () => Promise.reject(timeoutError())],
    [
      "本文を読む間の拒否",
      async () =>
        ({
          ok: true,
          json: () => Promise.reject(timeoutError()),
        }) as unknown as Response,
    ],
  ])("地名が時間切れ（%s）なら座標の表示で終わる", async (_name, place) => {
    mockFetch.mockImplementation((url) =>
      String(url).includes("open-meteo")
        ? Promise.resolve(respond(createDailyResponse(0)))
        : place(),
    );

    await expect(fetchWeatherData(LAT, LON)).resolves.toMatchObject({
      location: COORDINATES,
    });
  });
});
