import { fetchForecast } from "../../api/fetchForecast";
import {
  createDailyResponse,
  mockFetch,
  resetWeatherApiMocks,
} from "./testUtils";

const ok = () =>
  ({ ok: true, json: async () => createDailyResponse(0) }) as Response;

describe("fetchForecast の共有", () => {
  beforeEach(() => {
    resetWeatherApiMocks();
    mockFetch.mockImplementation(async () => ok());
  });

  it("丸めた座標が同じ取得は、終わるまで 1 つの要求にまとめ、終わったら新しく取る", async () => {
    const results = await Promise.all([
      fetchForecast(35.6762, 139.6503, true),
      fetchForecast(35.6799, 139.6501, true),
    ]);
    expect(results[0]).toBe(results[1]);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    await fetchForecast(35.6762, 139.6503, true);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("時間別の有無が違えば、まとめない", async () => {
    await Promise.all([
      fetchForecast(35.6762, 139.6503, true),
      fetchForecast(35.6762, 139.6503, false),
    ]);

    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("失敗は待っている全員に伝え、次は新しく取る", async () => {
    mockFetch.mockRejectedValueOnce(new Error("offline"));
    const results = await Promise.allSettled([
      fetchForecast(35.6762, 139.6503, true),
      fetchForecast(35.6762, 139.6503, true),
    ]);
    expect(results.map(({ status }) => status)).toEqual([
      "rejected",
      "rejected",
    ]);

    await expect(fetchForecast(35.6762, 139.6503, true)).resolves.toBeDefined();
  });
});
