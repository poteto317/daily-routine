jest.mock("../weather-api", () => ({
  fetchWeatherDataInStages: jest.fn(),
}));
jest.mock("../weather-cache", () => ({
  cacheWeatherData: jest.fn(),
  getPreferredWeatherLocation: jest.fn(() => null),
  updateCachedWeatherLocation: jest.fn(),
}));

import { createQueryClient } from "@/lib/queryClient";
import { fetchWeatherDataInStages } from "../weather-api";
import {
  cacheWeatherData,
  updateCachedWeatherLocation,
} from "../weather-cache";
import { createWeatherPageLoadAction } from "../page/weatherPageLoadAction";

const TOKYO = [35.6762, 139.6503] as const;
const weatherData = {
  location: "35.68, 139.65",
  lastUpdated: "2026-02-13T00:00:00.000Z",
  forecasts: [],
  hourly: [],
};

describe("weatherPageLoadAction", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("予報を保存して返し、後から決まった地名も保存して返す", async () => {
    (fetchWeatherDataInStages as jest.Mock).mockResolvedValue({
      weatherData,
      lateLocation: Promise.resolve("東京"),
    });

    const loaded = await createWeatherPageLoadAction(createQueryClient())(
      ...TOKYO,
    );

    expect(fetchWeatherDataInStages).toHaveBeenCalledWith(...TOKYO, true);
    expect(loaded.weatherData).toEqual(weatherData);
    expect(cacheWeatherData).toHaveBeenCalledWith(weatherData, ...TOKYO);
    await expect(loaded.lateWeatherData).resolves.toEqual({
      ...weatherData,
      location: "東京",
    });
    expect(updateCachedWeatherLocation).toHaveBeenCalledWith(
      weatherData,
      ...TOKYO,
      "東京",
    );
  });
});
