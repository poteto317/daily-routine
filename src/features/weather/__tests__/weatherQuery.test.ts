jest.mock("../weather-api", () => ({ fetchWeatherDataInStages: jest.fn() }));

import { onlineManager } from "@tanstack/react-query";
import { createQueryClient } from "@/lib/queryClient";
import {
  fetchWeatherDataInStages,
  type StagedWeatherData,
} from "../weather-api";
import { fetchSharedWeatherDataInStages } from "../query/weatherQuery";

const mockFetch = fetchWeatherDataInStages as jest.MockedFunction<
  typeof fetchWeatherDataInStages
>;

const staged = (location: string): StagedWeatherData => ({
  weatherData: {
    location,
    lastUpdated: "2026-02-13T00:00:00.000Z",
    forecasts: [],
    hourly: [],
  },
  lateLocation: null,
});

const TOKYO = [35.6762, 139.6503, true] as const;
const OSAKA = [34.6937, 135.5023, true] as const;

describe("fetchSharedWeatherDataInStages", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("同じ場所の取得が進行中なら、通信は 1 回にまとまる", async () => {
    const queryClient = createQueryClient();
    let resolveFetch: (value: StagedWeatherData) => void = () => {};
    mockFetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const preload = fetchSharedWeatherDataInStages(queryClient, ...TOKYO);
    const page = fetchSharedWeatherDataInStages(queryClient, ...TOKYO);
    resolveFetch(staged("東京"));

    await expect(Promise.all([preload, page])).resolves.toEqual([
      staged("東京"),
      staged("東京"),
    ]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(...TOKYO);
  });

  it("場所が違えば、同時でも別に取得する", async () => {
    const queryClient = createQueryClient();
    mockFetch.mockImplementation(async (latitude) =>
      staged(latitude === TOKYO[0] ? "東京" : "大阪"),
    );

    await expect(
      Promise.all([
        fetchSharedWeatherDataInStages(queryClient, ...TOKYO),
        fetchSharedWeatherDataInStages(queryClient, ...OSAKA),
      ]),
    ).resolves.toEqual([staged("東京"), staged("大阪")]);
  });

  it("取得が終わった後は取り直す（鮮度は端末の保存で判定する）", async () => {
    const queryClient = createQueryClient();
    mockFetch
      .mockResolvedValueOnce(staged("1 回目"))
      .mockResolvedValueOnce(staged("2 回目"));

    await fetchSharedWeatherDataInStages(queryClient, ...TOKYO);

    await expect(
      fetchSharedWeatherDataInStages(queryClient, ...TOKYO),
    ).resolves.toEqual(staged("2 回目"));
  });

  it("失敗したら再試行せずにエラーを返し、次の呼び出しで取り直す", async () => {
    const queryClient = createQueryClient();
    mockFetch
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(staged("東京"));

    await expect(
      fetchSharedWeatherDataInStages(queryClient, ...TOKYO),
    ).rejects.toThrow("network");
    expect(mockFetch).toHaveBeenCalledTimes(1);

    await expect(
      fetchSharedWeatherDataInStages(queryClient, ...TOKYO),
    ).resolves.toEqual(staged("東京"));
  });

  it("オフラインでも待ち続けず、取得を実行してエラーを返す", async () => {
    onlineManager.setOnline(false);
    mockFetch.mockRejectedValue(new Error("offline"));

    await expect(
      fetchSharedWeatherDataInStages(createQueryClient(), ...TOKYO),
    ).rejects.toThrow("offline");
  });
});
