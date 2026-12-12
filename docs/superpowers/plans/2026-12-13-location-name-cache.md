# 天気の地名逆引き: 表示の復旧とキャッシュ強化 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development。手順はチェックボックス（`- [ ]`）。

**Goal:** 本番の CSP で Nominatim を許可して地名表示を復旧し、キャッシュと重複排除で呼び出しを減らす（カード #83）。

**設計書:** `docs/superpowers/specs/2026-12-13-location-name-cache-design.md`

## Global Constraints

- `connect-src` に足すのは `https://nominatim.openstreetmap.org` だけ。
- 地名キャッシュは最大 10 地点、期限 30 日、localStorage のキーは `weather_location_name_cache`、形式は配列。
- 失敗と地名なしはキャッシュしない。
- `AGENTS.md` に従う（コンポーネントを触る前に `node_modules/next/dist/docs/` を確認）。
- テストを先に書いて失敗を確かめる。実装者はコミットしない。コメントは日本語。

---

### Task 1: CSP、キャッシュ、重複排除、帰属表示

**Files:**

- Modify: `src/lib/securityHeaders.ts`、`src/lib/__tests__/securityHeaders.test.ts`
- Modify: `src/features/weather/api/locationNameCache.ts`、`api/location.ts`
- Modify: `src/features/weather/__tests__/weather-api/getLocationName.test.ts`、`testUtils.ts`
- Modify: `src/features/weather/page/WeatherFooter.tsx`、`locales/ja.json`
- Create: `src/features/weather/__tests__/weather-page/WeatherFooter.test.tsx`
- Modify: `docs/04-reference/features.md`（天気の節に追記）

**Interfaces:**

- `locationNameCacheKey(latitude: number, longitude: number): string`（export する）
- `readCachedLocationName(latitude, longitude, now)` / `writeCachedLocationName(latitude, longitude, name)` はシグネチャを変えない
- `resetPendingLocationNamesForTests(): void`（`api/location.ts`）

- [ ] **Step 1: 失敗するテストを書く**

`securityHeaders.test.ts`: 期待値 `CONNECT_SRC` の `https://api.open-meteo.com` の直後に `https://nominatim.openstreetmap.org` を足す。

`testUtils.ts` の `resetWeatherApiMocks` で `resetPendingLocationNamesForTests()`（`../../api/location` から import）も呼ぶ。`getLocationName.test.ts` の `beforeEach` でも呼ぶ。

`getLocationName.test.ts`:

- 「座標と日本語指定を含む URL を User-Agent 付きで呼び出す」は、名前を「座標と日本語指定を含む URL を、ヘッダーを指定せずに呼び出す」にし、期待値を URL 1 引数だけにする。
- 保存値を直接書き換えている既存のキャッシュのテストは、配列形式（`JSON.parse(raw)[0]`）に直し、期限は 30 日（`30 * 24 * 60 * 60 * 1000`）で確かめる。期限ちょうどの境界は、`jest.spyOn(Date, "now")` で時刻を固定して確かめ、終了時に `mockRestore` する。
- 次を足す（`readCachedLocationName` と `writeCachedLocationName` は `../../api/locationNameCache` から import する）。

```ts
const DAY = 24 * 60 * 60 * 1000;
const STORAGE_KEY = "weather_location_name_cache";
const storedKeys = () =>
  (JSON.parse(localStorage.getItem(STORAGE_KEY)!) as { key: string }[]).map(
    (entry) => entry.key,
  );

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
    JSON.stringify({ key: "35.68,139.65", name: "旧", timestamp: Date.now() }),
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

it("同じ丸め座標の同時呼び出しは通信 1 回", async () => {
  respondWith({ address: { city: "千代田区" } });
  await expect(
    Promise.all([getLocationName(LAT, LON), getLocationName(35.684, 139.651)]),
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
```

`WeatherFooter.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { WeatherFooter } from "../../page/WeatherFooter";

it("地名の出典として OpenStreetMap の帰属表示を出す", () => {
  render(<WeatherFooter lastUpdated="2026-12-13T00:00:00.000Z" />);
  const link = screen.getByRole("link", {
    name: "© OpenStreetMap contributors",
  });
  expect(link).toHaveAttribute(
    "href",
    "https://www.openstreetmap.org/copyright",
  );
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});
```

- [ ] **Step 2: 失敗を確かめる**

Run: `npm test -- src/features/weather src/lib/__tests__/securityHeaders`
Expected: FAIL

- [ ] **Step 3: 実装する**

`securityHeaders.ts` の `CONNECT_SRC` で `"https://api.open-meteo.com",` の次に `"https://nominatim.openstreetmap.org",` を足す。

`locationNameCache.ts`（`WEATHER_CACHE_DURATION` の import はやめる）:

```ts
const WEATHER_LOCATION_NAME_CACHE_KEY = "weather_location_name_cache";
/** 地名はまれにしか変わらないので、天気の期限とは分ける */
const LOCATION_NAME_CACHE_DURATION = 30 * 24 * 60 * 60 * 1000;
const MAX_LOCATION_NAME_ENTRIES = 10;

type LocationNameCacheEntry = {
  key: string;
  name: string;
  timestamp: number;
};

export const locationNameCacheKey = (
  latitude: number,
  longitude: number,
): string => `${latitude.toFixed(2)},${longitude.toFixed(2)}`;

const isFreshEntry = (
  value: unknown,
  now: number,
): value is LocationNameCacheEntry => {
  if (!value || typeof value !== "object") return false;
  const { key, name, timestamp } = value as Partial<LocationNameCacheEntry>;
  return (
    typeof key === "string" &&
    typeof name === "string" &&
    name.length > 0 &&
    typeof timestamp === "number" &&
    Number.isFinite(timestamp) &&
    now - timestamp <= LOCATION_NAME_CACHE_DURATION
  );
};

/** 期限内の要素だけを、保存が古い順で返す。読めない値は空とみなす */
const readFreshEntries = (now: number): LocationNameCacheEntry[] => {
  try {
    const raw = localStorage.getItem(WEATHER_LOCATION_NAME_CACHE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value) => isFreshEntry(value, now));
  } catch {
    return [];
  }
};

export const readCachedLocationName = (
  latitude: number,
  longitude: number,
  now: number,
): string | null => {
  const key = locationNameCacheKey(latitude, longitude);
  return readFreshEntries(now).find((entry) => entry.key === key)?.name ?? null;
};

export const writeCachedLocationName = (
  latitude: number,
  longitude: number,
  name: string,
): void => {
  const key = locationNameCacheKey(latitude, longitude);
  const timestamp = Date.now();
  const others = readFreshEntries(timestamp).filter(
    (entry) => entry.key !== key,
  );
  const entries = [...others, { key, name, timestamp }].slice(
    -MAX_LOCATION_NAME_ENTRIES,
  );
  try {
    localStorage.setItem(
      WEATHER_LOCATION_NAME_CACHE_KEY,
      JSON.stringify(entries),
    );
  } catch {
    // 保存失敗は握り、呼び出し元は地名をそのまま返す
  }
};
```

`location.ts`: 現在の `getLocationName` の `try` 部分を `requestLocationName(latitude, longitude): Promise<string>` にし（`fetch` は URL 1 引数だけ）、次を足す。

```ts
/** 取得中の地名。同じ丸め座標への呼び出しを 1 本にまとめる */
const pendingNames = new Map<string, Promise<string>>();

export const resetPendingLocationNamesForTests = (): void => {
  pendingNames.clear();
};

export const getLocationName = (
  latitude: number,
  longitude: number,
): Promise<string> => {
  const cached = readCachedLocationName(latitude, longitude, Date.now());
  if (cached !== null) return Promise.resolve(cached);

  const key = locationNameCacheKey(latitude, longitude);
  const pending = pendingNames.get(key);
  if (pending) return pending;

  const request = requestLocationName(latitude, longitude).finally(() => {
    pendingNames.delete(key);
  });
  pendingNames.set(key, request);
  return request;
};
```

`locales/ja.json` の `weatherFooter` に `"placeNameLabel": "地名:"` と `"placeNameAttribution": "© OpenStreetMap contributors"` を足す。`WeatherFooter.tsx` は、既存の `<p>` の下に同じ文字色の `<p>` を足し、ラベルと `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">` を出す。

`docs/04-reference/features.md` の天気の節に追記: 「地名は OpenStreetMap Nominatim に丸めた座標を送って取得し、端末に 30 日（最大 10 地点）保存する。」

- [ ] **Step 4: 通ることを確かめる**

Run: `npm test && npm run lint && npm run typecheck && npm run build`
Expected: すべて成功

---

## PR 本文への引き継ぎ（`/pr-ja`）

- デプロイは通常の Web のデプロイ。本番で地名が出ることは、デプロイ後に確認する（未確認）。
- 送信先の告知は #84 で扱う。
