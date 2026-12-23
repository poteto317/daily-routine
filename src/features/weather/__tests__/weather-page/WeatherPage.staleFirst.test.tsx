import { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";

jest.mock("../../page/geolocation", () => ({ getUserLocation: jest.fn() }));

import { getUserLocation } from "../../page/geolocation";
import { WEATHER_REFRESH_TEXT, WEATHER_STATUS_MESSAGES } from "../../texts";
import { usePreloadWeather } from "../../usePreloadWeather";
import {
  clearPreferredWeatherLocation,
  clearWeatherCache,
  savePreferredWeatherLocation,
} from "../../weather-cache";
import { WeatherPage } from "../../WeatherPage";
import {
  createDailyResponse,
  mockFetch,
  resetWeatherApiMocks,
} from "../weather-api/testUtils";

const NOW = Date.parse("2026-02-09T12:00:00+09:00");
const HOUR = 60 * 60 * 1000;
const OSAKA = { latitude: 34.69, longitude: 135.5 };

const respond = (body: unknown) =>
  ({ ok: true, json: async () => body }) as Response;

const flush = () => act(async () => await jest.advanceTimersByTimeAsync(0));

type Reply = { url: URL; settle: (result: Response | Error) => void };
let forecasts: Reply[] = [];
let names: Reply[] = [];

const settle = async (reply: Reply, result: Response | Error) => {
  reply.settle(result);
  await flush();
};

/** 最高気温で予報を見分ける */
const forecast = (high: number) => {
  const body = createDailyResponse(0);
  body.daily.temperature_2m_max = [high];
  body.hourly = {
    time: ["2026-02-09T12:00"],
    temperature_2m: [high],
    precipitation_probability: [0],
    relative_humidity_2m: [50],
    wind_speed_10m: [1],
    weather_code: [0],
  };
  return respond(body);
};
const name = (city: string) => respond({ address: { city } });

const saved = () => JSON.parse(localStorage.getItem("weather_cache")!);

const save = (age: number, overrides: object = {}) =>
  localStorage.setItem(
    "weather_cache",
    JSON.stringify({
      location: "東京都",
      lastUpdated: new Date(NOW - age).toISOString(),
      forecasts: [
        {
          date: "2026-02-09",
          dayOfWeek: "月",
          weather: "sunny",
          temperature: { high: 11, low: 1 },
          precipitation: 0,
          description: "",
        },
      ],
      hourly: [],
      latitude: 35.6762,
      longitude: 139.6503,
      timestamp: NOW - age,
      ...overrides,
    }),
  );

const isShown = (high: number) =>
  screen.queryAllByText(new RegExp(`^${high}°`)).length > 0;
const status = () => screen.getByRole("status").textContent;
const refreshButton = () =>
  screen.getByRole("button", { name: WEATHER_REFRESH_TEXT.action });
const queryRefreshButton = () =>
  screen.queryByRole("button", { name: WEATHER_REFRESH_TEXT.action });
const useCurrentLocation = async () => {
  fireEvent.click(screen.getByRole("button", { name: "現在地を使用" }));
  await flush();
};

const Preload = () => {
  usePreloadWeather();
  return null;
};

/** 通信だけを差し替え、保存から表示までをつなげて確かめる */
describe("WeatherPage: 前回の予報を先に表示する", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    localStorage.clear();
    resetWeatherApiMocks();
    forecasts = [];
    names = [];
    mockFetch.mockImplementation(
      (input) =>
        new Promise((resolve, reject) => {
          const url = new URL(String(input));
          const list = url.hostname.includes("open-meteo") ? forecasts : names;
          list.push({
            url,
            settle: (result) =>
              result instanceof Error ? reject(result) : resolve(result),
          });
        }),
    );
    (getUserLocation as jest.Mock).mockResolvedValue(OSAKA);
    jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const open = async (ui = <WeatherPage />) => {
    const view = render(ui);
    await flush();
    return view;
  };

  it("古い予報を応答の前に表示し、届いたら差し替えて帯を消す", async () => {
    save(HOUR);
    await open();

    expect(isShown(11)).toBe(true);
    expect(status()).toBe(WEATHER_REFRESH_TEXT.refreshing);

    await settle(forecasts[0], forecast(22));

    expect(isShown(22)).toBe(true);
    expect(isShown(11)).toBe(false);
    expect(status()).toBe("");
    expect(queryRefreshButton()).toBeNull();
    expect(saved().forecasts[0].temperature.high).toBe(22);
  });

  it("読み上げの領域は、最初は空で置かれ、同じ要素のまま文言が入る", async () => {
    save(HOUR);
    render(<WeatherPage />);
    const region = screen.getByRole("status");
    await flush();

    expect(screen.getByRole("status")).toBe(region);
    expect(region).toHaveTextContent(WEATHER_REFRESH_TEXT.refreshing);
  });

  it.each([
    ["12 時間を過ぎた", () => save(13 * HOUR)],
    ["保存時刻が未来の", () => save(-HOUR)],
    ["場所が違う", () => save(HOUR, OSAKA)],
  ])("%s予報は表示せず、読み込み中にする", async (_name, prepare) => {
    prepare();
    await open();

    expect(isShown(11)).toBe(false);
    expect(screen.getByText("天気データを読み込み中...")).toBeInTheDocument();
  });

  it("30 分以内の予報があれば、予報を取りに行かない", async () => {
    save(HOUR / 2);
    await open();

    expect(isShown(11)).toBe(true);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(queryRefreshButton()).toBeNull();
  });

  it("更新に失敗しても前回の予報を残し、「更新する」で取り直せる", async () => {
    save(HOUR);
    await open();

    fireEvent.click(refreshButton());
    expect(forecasts).toHaveLength(1);
    expect(refreshButton()).toHaveAttribute("aria-disabled", "true");

    await settle(forecasts[0], new Error("offline"));
    expect(isShown(11)).toBe(true);
    expect(status()).toBe(WEATHER_REFRESH_TEXT.failed);

    refreshButton().focus();
    fireEvent.click(refreshButton());
    fireEvent.click(refreshButton());
    await flush();
    expect(forecasts).toHaveLength(2);
    expect(status()).toBe(WEATHER_REFRESH_TEXT.refreshing);
    expect(refreshButton()).toHaveFocus();

    await settle(forecasts[1], forecast(22));
    expect(isShown(22)).toBe(true);
    // ボタンが消えるので、フォーカスは本文へ移る
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("フォーカスが帯の外にあれば、更新が終わっても動かさない", async () => {
    save(HOUR);
    await open();
    const button = screen.getByRole("button", { name: "現在地を使用" });
    button.focus();

    await settle(forecasts[0], forecast(22));

    expect(button).toHaveFocus();
  });

  it.each([
    ["結果", () => forecast(22)],
    ["失敗", () => new Error("offline")],
  ])(
    "更新中に場所を替えると帯が消え、遅れて届いた%sで表示も保存も変わらない",
    async (_name, late) => {
      save(HOUR);
      await open();
      await useCurrentLocation();
      await settle(forecasts[1], forecast(33));
      expect(isShown(33)).toBe(true);
      expect(status()).toBe("");

      await settle(forecasts[0], late());

      expect(isShown(33)).toBe(true);
      expect(status()).toBe("");
      expect(saved()).toMatchObject(OSAKA);
    },
  );

  it("更新に失敗した後に場所を替えても、帯が消える", async () => {
    save(HOUR);
    await open();
    await settle(forecasts[0], new Error("offline"));

    await useCurrentLocation();
    await settle(forecasts[1], forecast(33));

    expect(status()).toBe("");
    expect(queryRefreshButton()).toBeNull();
  });

  it("場所を保存した後に予報だけ失敗したら、両方を知らせ、「更新する」は新しい場所を取る", async () => {
    save(HOUR);
    await open();
    await settle(forecasts[0], new Error("offline"));
    await useCurrentLocation();
    await settle(forecasts[1], new Error("offline"));

    expect(
      screen.getByText(WEATHER_STATUS_MESSAGES.locationError),
    ).toBeInTheDocument();
    expect(status()).toBe(WEATHER_REFRESH_TEXT.failed);

    fireEvent.click(refreshButton());
    await flush();
    expect(forecasts[2].url.searchParams.get("latitude")).toBe("34.69");

    await settle(forecasts[2], forecast(33));
    expect(isShown(33)).toBe(true);
    expect(saved()).toMatchObject(OSAKA);
  });

  it("場所をリセットした後に届いた予報は保存しない", async () => {
    savePreferredWeatherLocation(OSAKA.latitude, OSAKA.longitude);
    const { unmount } = await open();
    unmount();
    clearPreferredWeatherLocation();
    clearWeatherCache();

    await settle(forecasts[0], forecast(33));

    expect(localStorage.getItem("weather_cache")).toBeNull();
  });

  it("予報が無いときの再試行は、読み込み中に戻して天気だけを取り直す", async () => {
    await open();
    await settle(forecasts[0], new Error("offline"));

    fireEvent.click(screen.getByRole("button", { name: "再試行" }));
    await flush();

    expect(screen.getByText("天気データを読み込み中...")).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveFocus();
    expect(forecasts).toHaveLength(2);

    await settle(forecasts[1], forecast(22));
    expect(isShown(22)).toBe(true);
  });

  it("先読みの途中で開いても要求は 1 回で、地名も後から出る", async () => {
    save(HOUR);
    render(<Preload />);
    await act(async () => await jest.advanceTimersByTimeAsync(1000));
    expect(forecasts).toHaveLength(1);

    const page = await open();
    expect(forecasts).toHaveLength(1);
    page.unmount();

    // 予報は届き、地名を待っている間
    await settle(forecasts[0], forecast(22));
    await open();
    expect(isShown(22)).toBe(true);
    expect(forecasts).toHaveLength(1);
    expect(screen.getByText(/35\.68, 139\.65/)).toBeInTheDocument();

    await settle(names[0], name("千代田区"));
    expect(names).toHaveLength(1);
    expect(screen.getByText(/千代田区/)).toBeInTheDocument();
    expect(saved().location).toBe("千代田区");
  });

  it("保存した座標が選択中の座標と少し違っても、地名を入れる", async () => {
    save(0, { latitude: 35.7, longitude: 139.7, location: "35.70, 139.70" });
    await open();

    await settle(names[0], name("荒川区"));

    expect(screen.getByText(/荒川区/)).toBeInTheDocument();
    expect(saved().location).toBe("荒川区");
  });

  it("古い予報の地名が座標のままで、地名が先に届いても、更新が反映される", async () => {
    save(HOUR, { location: "35.68, 139.65" });
    await open();

    await settle(names[0], name("千代田区"));
    await settle(forecasts[0], forecast(22));

    expect(isShown(22)).toBe(true);
    expect(status()).toBe("");
    expect(screen.getByText(/千代田区/)).toBeInTheDocument();
  });

  it("effect が 2 回動いても、要求は 1 回で結果が反映される", async () => {
    save(HOUR);
    await open(
      <StrictMode>
        <WeatherPage />
      </StrictMode>,
    );
    expect(forecasts).toHaveLength(1);

    await settle(forecasts[0], forecast(22));

    expect(isShown(22)).toBe(true);
    expect(status()).toBe("");
  });
});
