import { getLocationName } from "../../api";
import { resetPendingLocationNamesForTests } from "../../api/location";
import {
  readCachedLocationName,
  writeCachedLocationName,
} from "../../api/locationNameCache";
import { mockFetch } from "./testUtils";

const LAT = 35.6762;
const LON = 139.6503;
const FALLBACK = "35.68, 139.65";
const DAY = 24 * 60 * 60 * 1000;
const STORAGE_KEY = "weather_location_name_cache";
const storedKeys = () =>
  (JSON.parse(localStorage.getItem(STORAGE_KEY)!) as { key: string }[]).map(
    (entry) => entry.key,
  );

/** 地名 API の応答本文を返す fetch の結果を作る */
const respondWith = (body: unknown) =>
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: async () => body,
  } as Response);

describe("getLocationName", () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    localStorage.clear();
    mockFetch.mockReset();
    resetPendingLocationNamesForTests();
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
    jest.restoreAllMocks();
  });

  it("座標と日本語指定を含む URL を、ヘッダーを指定せず、時間切れだけを付けて呼び出す", async () => {
    respondWith({ address: { city: "千代田区" } });

    await getLocationName(LAT, LON);

    expect(mockFetch).toHaveBeenCalledWith(
      "https://nominatim.openstreetmap.org/reverse?format=json&lat=35.68&lon=139.65&accept-language=ja",
      { signal: expect.any(AbortSignal) },
    );
  });

  it.each([
    ["city", { city: "千代田区", town: "町", state: "東京都" }, "千代田区"],
    ["town", { town: "町", village: "村", state: "県" }, "町"],
    ["village", { village: "村", county: "郡" }, "村"],
    ["county", { county: "郡", state: "県" }, "郡"],
    ["state", { state: "県" }, "県"],
  ])("address の %s を優先順位に従って返す", async (_field, address, name) => {
    respondWith({ address });

    await expect(getLocationName(LAT, LON)).resolves.toBe(name);
  });

  it("address に地名の項目が 1 つも無ければ座標を返す", async () => {
    respondWith({ address: { country: "日本", postcode: "100-0001" } });

    await expect(getLocationName(LAT, LON)).resolves.toBe(FALLBACK);
  });

  it("地名の項目が空文字なら次の項目へ進み、すべて空なら座標を返す", async () => {
    respondWith({ address: { city: "", town: "", state: "東京都" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe("東京都");

    localStorage.clear();
    respondWith({ address: { city: "", town: "" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe(FALLBACK);
  });

  it("address が無い応答なら座標を返す", async () => {
    respondWith({ error: "Unable to geocode" });

    await expect(getLocationName(LAT, LON)).resolves.toBe(FALLBACK);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("応答が ok でなければ本文を読まずに座標を返す", async () => {
    const json = jest.fn();
    mockFetch.mockResolvedValueOnce({ ok: false, status: 429, json } as never);

    await expect(getLocationName(LAT, LON)).resolves.toBe(FALLBACK);
    expect(json).not.toHaveBeenCalled();
  });

  it("通信に失敗したら座標を返し、エラーをログに残す", async () => {
    const error = new TypeError("Failed to fetch");
    mockFetch.mockRejectedValueOnce(error);

    await expect(getLocationName(LAT, LON)).resolves.toBe(FALLBACK);
    expect(consoleErrorSpy).toHaveBeenCalledWith("地名の取得に失敗:", error);
  });

  it("本文が JSON として読めなければ座標を返す", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    } as unknown as Response);

    await expect(getLocationName(LAT, LON)).resolves.toBe(FALLBACK);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
  });

  it("本文が null なら座標を返す（例外は握りつぶしてログに残す）", async () => {
    respondWith(null);

    await expect(getLocationName(LAT, LON)).resolves.toBe(FALLBACK);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
  });

  it("座標は小数第 2 位に丸めて表示する", async () => {
    mockFetch.mockRejectedValueOnce(new Error("offline"));

    await expect(getLocationName(-33.8688, 151.2093)).resolves.toBe(
      "-33.87, 151.21",
    );
  });

  it("住所地名をキャッシュし、2 回目と丸め一致座標は fetch しない", async () => {
    respondWith({ address: { city: "千代田区" } });

    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");
    await expect(getLocationName(35.684, 139.651)).resolves.toBe("千代田区");

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("別座標は再 fetch する", async () => {
    respondWith({ address: { city: "千代田区" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");

    respondWith({ address: { city: "大阪市" } });
    await expect(getLocationName(34.69, 135.5)).resolves.toBe("大阪市");

    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("期限ちょうどは HIT、+1ms は再 fetch する", async () => {
    const now = Date.now();
    const nowSpy = jest.spyOn(Date, "now").mockReturnValue(now);
    respondWith({ address: { city: "千代田区" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");

    const [entry] = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    entry.timestamp = now - 30 * DAY;
    localStorage.setItem(STORAGE_KEY, JSON.stringify([entry]));
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");
    expect(mockFetch).toHaveBeenCalledTimes(1);

    entry.timestamp = now - (30 * DAY + 1);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([entry]));
    respondWith({ address: { city: "新宿区" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe("新宿区");
    expect(mockFetch).toHaveBeenCalledTimes(2);
    nowSpy.mockRestore();
  });

  it("壊れたキャッシュ JSON のあとは再 fetch する", async () => {
    localStorage.setItem("weather_location_name_cache", "{broken");
    respondWith({ address: { city: "千代田区" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("!ok のフォールバックはキャッシュしない", async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 500 } as Response);
    await expect(getLocationName(LAT, LON)).resolves.toBe(FALLBACK);
    respondWith({ address: { city: "千代田区" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("フォールバック座標文字はキャッシュしない", async () => {
    respondWith({ address: {} });

    await expect(getLocationName(LAT, LON)).resolves.toBe(FALLBACK);
    respondWith({ address: { city: "千代田区" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");

    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("2 地点を交互に取得しても、2 回目以降は通信しない", async () => {
    respondWith({ address: { city: "千代田区" } });
    respondWith({ address: { city: "大阪市" } });
    await getLocationName(LAT, LON);
    await getLocationName(34.69, 135.5);
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");
    await expect(getLocationName(34.69, 135.5)).resolves.toBe("大阪市");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("11 地点目を保存すると、最も古い地点だけが消える", async () => {
    for (let i = 0; i < 11; i += 1) {
      respondWith({ address: { city: `市${i}` } });
      await getLocationName(i, 100);
    }
    expect(storedKeys()).toEqual(
      Array.from({ length: 10 }, (_, i) => `${(i + 1).toFixed(2)},100.00`),
    );
  });

  it("保存のときに期限切れを取り除き、同じ地点は 1 件にする", async () => {
    const now = Date.now();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        { key: "1.00,100.00", name: "期限切れ", timestamp: now - 31 * DAY },
        { key: "35.68,139.65", name: "古い名前", timestamp: now - 31 * DAY },
      ]),
    );
    respondWith({ address: { city: "千代田区" } });
    await getLocationName(LAT, LON);
    expect(storedKeys()).toEqual(["35.68,139.65"]);
  });

  it("旧形式の保存値は、期限内でも無視して取り直す", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        key: "35.68,139.65",
        name: "旧",
        timestamp: Date.now(),
      }),
    );
    respondWith({ address: { city: "千代田区" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("壊れた要素は飛ばし、残りの期限内の要素を使う", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        null,
        1,
        { key: "35.68,139.65" },
        { key: "35.68,139.65", name: "千代田区", timestamp: Date.now() },
      ]),
    );
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("同じ地点を保存し直すと 1 件になり、後の名前が残る", () => {
    writeCachedLocationName(LAT, LON, "古い名前");
    writeCachedLocationName(LAT, LON, "新しい名前");
    expect(storedKeys()).toEqual(["35.68,139.65"]);
    expect(readCachedLocationName(LAT, LON, Date.now())).toBe("新しい名前");
  });

  it("保存時刻が未来の要素は使わず取り直す", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        { key: "35.68,139.65", name: "未来", timestamp: Date.now() + DAY },
      ]),
    );
    respondWith({ address: { city: "千代田区" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");
  });

  it("同じ丸め座標の同時呼び出しは通信 1 回", async () => {
    respondWith({ address: { city: "千代田区" } });
    await expect(
      Promise.all([
        getLocationName(LAT, LON),
        getLocationName(35.684, 139.651),
      ]),
    ).resolves.toEqual(["千代田区", "千代田区"]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("同時呼び出しが失敗したら全員に座標を返し、次の呼び出しは通信する", async () => {
    mockFetch.mockRejectedValueOnce(new Error("offline"));
    await expect(
      Promise.all([getLocationName(LAT, LON), getLocationName(LAT, LON)]),
    ).resolves.toEqual([FALLBACK, FALLBACK]);
    respondWith({ address: { city: "千代田区" } });
    await expect(getLocationName(LAT, LON)).resolves.toBe("千代田区");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});
