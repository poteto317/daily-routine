# 雪のにわかの天気コードの変換の修正と、天気コード・今日の時間別予報・事前読み込みの地点のテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 天気コード 85・86（雪のにわか）を `snowy` に直し、天気コードの変換の範囲の両端とすぐ外、JST の今日の時間別予報、事前読み込みの地点・失敗・アンマウントをテストで固定する。

**Architecture:** 本番のコードは `weatherCode.ts` の雪の判定だけを変える。テストは既存の 3 ファイル（`api.index.test.ts`・`hourlySelection.test.ts`・`usePreloadWeather.test.tsx`）に足す。

**Tech Stack:** TypeScript、Jest 30（jsdom）、React Testing Library

設計書: `docs/superpowers/specs/2026-12-07-weather-code-hourly-preload-design.md`

## ファイル

- 変更: `src/features/weather/api/weatherCode.ts`（雪の判定に 85〜86 を足す）
- 変更: `src/features/weather/__tests__/api.index.test.ts`（ケース 1〜3。`it.each` 2 つ（13 件・13 件）と `it` 1 つで 27 件）
- 変更: `src/features/weather/__tests__/hourlySelection.test.ts`（ケース 4〜6。`it` 3 つ）
- 変更: `src/features/weather/__tests__/usePreloadWeather.test.tsx`（ケース 7〜9。`it` 3 つ。`beforeEach` を `resetAllMocks` にする）

scratch の置き場所: `/private/tmp/claude-501/s/323146816349/scratchpad/impl47`

気をつける知見: L-059、L-169、L-175、L-616（設計書の「関係する知見」）。

---

### Task 1: 天気コードの変換のテストを足し、雪のにわかを直す

**Files:**

- Modify: `src/features/weather/__tests__/api.index.test.ts`
- Modify: `src/features/weather/api/weatherCode.ts`

- [x] **Step 1: テストを足す（ファイルの末尾）**

```ts
describe("weatherCode", () => {
  // 範囲の両端。範囲を縮める変異を見分ける
  it.each([
    [1, "partly-cloudy"],
    [2, "cloudy"],
    [3, "cloudy"],
    [51, "rainy"],
    [67, "rainy"],
    [71, "snowy"],
    [77, "snowy"],
    [80, "rainy"],
    [82, "rainy"],
    [85, "snowy"],
    [86, "snowy"],
    [95, "rainy"],
    [99, "rainy"],
  ] as const)("天気コード %i は %s に変換する", (code, expected) => {
    expect(weatherApi.mapWeatherCodeToType(code)).toBe(expected);
  });

  // 霧（45・48）と、範囲のすぐ外の値。範囲を広げる変異を見分ける
  it.each([45, 48, 4, 50, 68, 70, 78, 79, 83, 84, 87, 94, 100])(
    "どの範囲にも当たらない天気コード %i は partly-cloudy になる（今の値の固定）",
    (code) => {
      expect(weatherApi.mapWeatherCodeToType(code)).toBe("partly-cloudy");
    },
  );

  it("想定外の天気の説明は空文字", () => {
    expect(weatherApi.getWeatherDescription("unknown" as never)).toBe("");
  });
});
```

- [x] **Step 2: 直す前に、85・86 だけが落ちることを確かめる**

Run: `npx jest src/features/weather/__tests__/api.index.test.ts`
Expected: 2 件 FAIL（「天気コード 85 は snowy に変換する」「天気コード 86 は snowy に変換する」。`partly-cloudy` を受け取る）、ほかは PASS。

- [x] **Step 3: 雪の判定に 85〜86 を足す**

`src/features/weather/api/weatherCode.ts` の 9 行目を次に置き換え、prettier をかける。

```ts
if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
  return "snowy";
}
```

Run: `npx prettier --write src/features/weather/api/weatherCode.ts && npx jest src/features/weather/__tests__/api.index.test.ts`
Expected: 28 件 PASS（既存 1 件と足した 27 件）。`weatherCode.ts` の 9〜11 行目が雪の判定、13〜15 行目が雨の判定の条件（`if (` は 12 行目）、19 行目が既定値、37 行目が説明の既定値になっていることを `cat -n` で確かめる（設計書の変異の行番号は修正後のこの値）。

### Task 2: 今日の時間別予報と、選んだ日の既定のテストを足す

**Files:**

- Modify: `src/features/weather/__tests__/hourlySelection.test.ts`

- [x] **Step 1: `describe("hourlySelection")` の閉じ括弧の前に足す**

```ts
it("isTodayForecastDate は選んだ日が無ければ false", () => {
  expect(isTodayForecastDate(null, new Date("2026-02-10T10:00:00.000Z"))).toBe(
    false,
  );
});

it("getDefaultSelectedForecastDate は日付が無ければ null", () => {
  expect(getDefaultSelectedForecastDate([], "2026-02-10")).toBeNull();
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
```

- [x] **Step 2: 実行する**

Run: `npx jest src/features/weather/__tests__/hourlySelection.test.ts`
Expected: 12 件 PASS（既存 9 件と足した 3 件）。

### Task 3: 事前読み込みの地点・失敗・アンマウントのテストを足す

**Files:**

- Modify: `src/features/weather/__tests__/usePreloadWeather.test.tsx`

- [x] **Step 1: import とモックの参照を足し、`beforeEach`・`afterEach` を置き換える**

import に `import { WEATHER_CONSOLE_MESSAGES } from "../texts";` を足す。`mockCacheWeatherData` の宣言の後に次を足す。

```ts
const mockGetPreferredWeatherLocation =
  weatherCache.getPreferredWeatherLocation as jest.MockedFunction<
    typeof weatherCache.getPreferredWeatherLocation
  >;
```

`describe("usePreloadWeather")` の `beforeEach`・`afterEach` を次にする（`clearAllMocks` は `mockReturnValue` と Once の値を消さないので `resetAllMocks` にし、工場関数の既定も決め直す。L-169）。

```ts
let logSpy: jest.SpyInstance;
let warnSpy: jest.SpyInstance;

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();
  logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
  warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

  mockGetPreferredWeatherLocation.mockReturnValue(null);
  mockFetchWeatherData.mockResolvedValue({
    location: "東京",
    lastUpdated: "2026-02-12T00:00:00.000Z",
    forecasts: [],
    hourly: [],
  });
});

afterEach(() => {
  jest.useRealTimers();
  logSpy.mockRestore();
  warnSpy.mockRestore();
});
```

- [x] **Step 2: 既存の `it` の後に足す**

```tsx
it("保存された地点があれば、その座標で 1 回だけ取得してキャッシュする", async () => {
  mockGetPreferredWeatherLocation.mockReturnValue({
    latitude: 34.69,
    longitude: 135.5,
  });

  render(<TestComponent />);
  jest.advanceTimersByTime(1000);

  await waitFor(() => {
    expect(mockCacheWeatherData).toHaveBeenCalledWith(
      expect.objectContaining({ location: "東京" }),
      34.69,
      135.5,
    );
  });
  expect(mockFetchWeatherData).toHaveBeenCalledTimes(1);
  expect(mockFetchWeatherData).toHaveBeenCalledWith(34.69, 135.5, true);
});

it("取得に失敗したら、キャッシュせず警告だけを出す", async () => {
  const error = new Error("network");
  mockFetchWeatherData.mockRejectedValueOnce(error);

  render(<TestComponent />);
  jest.advanceTimersByTime(1000);

  await waitFor(() => {
    expect(warnSpy).toHaveBeenCalledWith(
      WEATHER_CONSOLE_MESSAGES.preloadFailed,
      error,
    );
  });
  expect(mockCacheWeatherData).not.toHaveBeenCalled();
});

it("1 秒たつ前にアンマウントすると取得しない", async () => {
  const { unmount } = render(<TestComponent />);
  jest.advanceTimersByTime(999);
  expect(mockFetchWeatherData).not.toHaveBeenCalled();

  unmount();
  jest.advanceTimersByTime(1000);
  await Promise.resolve();

  expect(mockFetchWeatherData).not.toHaveBeenCalled();
});
```

- [x] **Step 3: 実行する**

Run: `npx jest src/features/weather/__tests__/usePreloadWeather.test.tsx`
Expected: 4 件 PASS（既存 1 件と足した 3 件）。

### Task 4: カバレッジと変異と検証

- [x] **Step 1: カバレッジ**

Run: 設計書の「テスト」のカバレッジのコマンド。
Expected: `usePreloadWeather.ts` は 100%。`hourlySelection.ts` で未実行の分岐は 18 行目の `?? null` だけ。`weatherCode.ts` で未実行は 29・31・33・35 行目だけ（範囲外）。

- [x] **Step 2: 変異 1〜39**

1. `mkdir -p /private/tmp/claude-501/s/323146816349/scratchpad/impl47 && cp src/features/weather/api/weatherCode.ts src/features/weather/page/hourlySelection.ts src/features/weather/usePreloadWeather.ts /private/tmp/claude-501/s/323146816349/scratchpad/impl47/`（Task 1 で直した後のものを控える）。元のコードで 3 ファイルのテストが通ることを確かめておく。
2. 設計書の変異 1〜39 を 1 つずつ入れる。`perl -i -pe 's/\Q<元>\E/<変異>/ if $. == N' <ファイル>`（`\Q…\E` で `(`・`)`・`|`・`?` を正規表現として解釈させない）。行を消す変異は `perl -i -ne 'print unless $. == N' <ファイル>`。
3. `diff` で控えと比べ、狙いの行だけが変わったことを確かめる。
4. 対象のテストファイルを実行し、落ちたテストの名前と `expect` が設計書の狙いどおりかを確かめる。狙いのテストを `-t` で単独に実行しても落ちることを確かめる。`-t` のパターンは次のとおり（`%i` は値に置き換わる）。
   - 変異 1〜13: `天気コード <値> は`（例: `天気コード 2 は`）。変異 7 は `天気コード 85 は` と `天気コード 86 は`
   - 変異 14〜24: `どの範囲にも当たらない天気コード <値> は`
   - 変異 25: `どの範囲にも当たらない天気コード`
   - 変異 26: `想定外の天気の説明は空文字`
   - 変異 27〜30: `JST の今日を選び`
   - 変異 31: `選んだ日が無ければ false`
   - 変異 32: `日付が無ければ null`
   - 変異 33〜35・39: `保存された地点があれば`
   - 変異 36: `取得に失敗したら`
   - 変異 37・38: `1 秒たつ前にアンマウント`（実装時点の名前。SRP の確認の後は `1 秒たつまでは取得せず`）
   - `-t "天気コード 1 は"` は `天気コード 1 は partly-cloudy に変換する` の 1 件だけに当たり、`どの範囲にも当たらない天気コード 100 は` には当たらないことを、実行した件数で確かめる（ほかの値のパターンも同じく 1 件だけに当たる）。
5. 控えから書き戻し、`cmp` で一致を確かめる。

全部終わったら 3 ファイルのテストをもう一度実行し、全件の PASS を確かめる。結果は変異ごとに、変わったファイルと行番号、落ちたテスト、落ちた理由、`-t` 単独の結果の表にして、このプランの末尾の「実装の結果」に書く。

- [x] **Step 3: 書式と検証**

Run: `npx prettier --write src/features/weather/api/weatherCode.ts src/features/weather/__tests__/api.index.test.ts src/features/weather/__tests__/hourlySelection.test.ts src/features/weather/__tests__/usePreloadWeather.test.tsx && npm run verify > /private/tmp/claude-501/s/323146816349/scratchpad/impl47/verify.txt 2>&1; echo "exit=$?"`
Expected: `exit=0`。`git status --short` で、変わったのは上の 4 ファイルと設計書・このプランだけ。コミットはしない（`/commit-ja` で行う）。

## 実装の結果

（実装時点の記録。）

### 件数

- Task 1: 直す前は `api.index.test.ts` の 28 件のうち 2 件が落ちた（「天気コード 85 は snowy に変換する」「天気コード 86 は snowy に変換する」。どちらも `partly-cloudy` を受け取った）。ほかの 26 件は通った。直した後は 28 件すべて通った。`weatherCode.ts` は 9〜11 行目が雪の判定、12〜18 行目が雨の判定（条件は 13〜15 行目）、19 行目が既定値、37 行目が説明の既定値になった。
- Task 2: `hourlySelection.test.ts` は 12 件すべて通った。
- Task 3: `usePreloadWeather.test.tsx` は 4 件すべて通った。
- 3 ファイルを合わせると 44 件すべて通った。

### カバレッジ

| ファイル               | 文     | 分岐   | 関数 | 行     | 未実行の行                          |
| ---------------------- | ------ | ------ | ---- | ------ | ----------------------------------- |
| `usePreloadWeather.ts` | 100%   | 100%   | 100% | 100%   | なし                                |
| `weatherCode.ts`       | 89.74% | 84.61% | 100% | 89.74% | 29・31・33・35 行目（範囲外）       |
| `hourlySelection.ts`   | 100%   | 95%    | 100% | 100%   | 18 行目の `?? null`（到達できない） |

予定どおりだった。

### 変異

控えは Task 1 で直した後の 3 ファイル。変異を入れる前に、3 ファイルのテストが 44 件すべて通ることを確かめた。どの変異も `diff` で狙いの 1 行だけが変わったことを確かめ、書き戻した後に `cmp` で控えと一致することを確かめた。`-t` 単独の実行は、どれも狙いのテストだけが実行されて落ち、ほかはスキップになった（`api.index.test.ts` は 27 件、`hourlySelection.test.ts` は 11 件、`usePreloadWeather.test.tsx` は 3 件がスキップ。変異 25 だけは 13 件が落ちて 15 件がスキップ）。値のパターン（例: `天気コード 1 は`、`どの範囲にも当たらない天気コード 4 は`）は、どれも 1 件だけに当たった。

`weatherCode.ts` の変異で落ちた `expect` は、ケース 1 では 33 行目の `expect(weatherApi.mapWeatherCodeToType(code)).toBe(expected)`、ケース 2 では 40 行目の `toBe("partly-cloudy")`、ケース 3 では 45 行目の `toBe("")`（行番号は `api.index.test.ts` のもの）。

| 変異 | ファイルと行番号                       | 落ちたテスト                                                                                            | 落ちた expect（受け取った値）                                                                                          | -t 単独                                 |
| ---- | -------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1    | `weatherCode.ts` 8 行目                | 天気コード 2 は cloudy に変換する                                                                       | `toBe("cloudy")`（`partly-cloudy`）                                                                                    | 1 件落ちた                              |
| 2    | `weatherCode.ts` 8 行目                | 天気コード 3 は cloudy に変換する                                                                       | `toBe("cloudy")`（`partly-cloudy`）                                                                                    | 1 件落ちた                              |
| 3    | `weatherCode.ts` 9 行目                | 天気コード 71 は snowy に変換する                                                                       | `toBe("snowy")`（`partly-cloudy`）                                                                                     | 1 件落ちた                              |
| 4    | `weatherCode.ts` 9 行目                | 天気コード 77 は snowy に変換する                                                                       | `toBe("snowy")`（`partly-cloudy`）                                                                                     | 1 件落ちた                              |
| 5    | `weatherCode.ts` 9 行目                | 天気コード 85 は snowy に変換する                                                                       | `toBe("snowy")`（`partly-cloudy`）                                                                                     | 1 件落ちた                              |
| 6    | `weatherCode.ts` 9 行目                | 天気コード 86 は snowy に変換する                                                                       | `toBe("snowy")`（`partly-cloudy`）                                                                                     | 1 件落ちた                              |
| 7    | `weatherCode.ts` 9 行目                | 天気コード 85・86 は snowy に変換する（2 件）                                                           | `toBe("snowy")`（`partly-cloudy`）                                                                                     | 85・86 のそれぞれで 1 件落ちた          |
| 8    | `weatherCode.ts` 13 行目               | 天気コード 51 は rainy に変換する                                                                       | `toBe("rainy")`（`partly-cloudy`）                                                                                     | 1 件落ちた                              |
| 9    | `weatherCode.ts` 13 行目               | 天気コード 67 は rainy に変換する                                                                       | `toBe("rainy")`（`partly-cloudy`）                                                                                     | 1 件落ちた                              |
| 10   | `weatherCode.ts` 14 行目               | 天気コード 80 は rainy に変換する                                                                       | `toBe("rainy")`（`partly-cloudy`）                                                                                     | 1 件落ちた                              |
| 11   | `weatherCode.ts` 14 行目               | 天気コード 82 は rainy に変換する                                                                       | `toBe("rainy")`（`partly-cloudy`）                                                                                     | 1 件落ちた                              |
| 12   | `weatherCode.ts` 15 行目               | 天気コード 95 は rainy に変換する                                                                       | `toBe("rainy")`（`partly-cloudy`）                                                                                     | 1 件落ちた                              |
| 13   | `weatherCode.ts` 15 行目               | 天気コード 99 は rainy に変換する                                                                       | `toBe("rainy")`（`partly-cloudy`）                                                                                     | 1 件落ちた                              |
| 14   | `weatherCode.ts` 8 行目                | どの範囲にも当たらない天気コード 4 は…                                                                  | `toBe("partly-cloudy")`（`cloudy`）                                                                                    | 1 件落ちた                              |
| 15   | `weatherCode.ts` 9 行目                | どの範囲にも当たらない天気コード 70 は…                                                                 | `toBe("partly-cloudy")`（`snowy`）                                                                                     | 1 件落ちた                              |
| 16   | `weatherCode.ts` 9 行目                | どの範囲にも当たらない天気コード 78 は…                                                                 | `toBe("partly-cloudy")`（`snowy`）                                                                                     | 1 件落ちた                              |
| 17   | `weatherCode.ts` 9 行目                | どの範囲にも当たらない天気コード 84 は…                                                                 | `toBe("partly-cloudy")`（`snowy`）                                                                                     | 1 件落ちた                              |
| 18   | `weatherCode.ts` 9 行目                | どの範囲にも当たらない天気コード 87 は…                                                                 | `toBe("partly-cloudy")`（`snowy`）                                                                                     | 1 件落ちた                              |
| 19   | `weatherCode.ts` 13 行目               | どの範囲にも当たらない天気コード 50 は…                                                                 | `toBe("partly-cloudy")`（`rainy`）                                                                                     | 1 件落ちた                              |
| 20   | `weatherCode.ts` 13 行目               | どの範囲にも当たらない天気コード 68 は…                                                                 | `toBe("partly-cloudy")`（`rainy`）                                                                                     | 1 件落ちた                              |
| 21   | `weatherCode.ts` 14 行目               | どの範囲にも当たらない天気コード 79 は…                                                                 | `toBe("partly-cloudy")`（`rainy`）                                                                                     | 1 件落ちた                              |
| 22   | `weatherCode.ts` 14 行目               | どの範囲にも当たらない天気コード 83 は…                                                                 | `toBe("partly-cloudy")`（`rainy`）                                                                                     | 1 件落ちた                              |
| 23   | `weatherCode.ts` 15 行目               | どの範囲にも当たらない天気コード 94 は…                                                                 | `toBe("partly-cloudy")`（`rainy`）                                                                                     | 1 件落ちた                              |
| 24   | `weatherCode.ts` 15 行目               | どの範囲にも当たらない天気コード 100 は…                                                                | `toBe("partly-cloudy")`（`rainy`）                                                                                     | 1 件落ちた                              |
| 25   | `weatherCode.ts` 19 行目               | どの範囲にも当たらない天気コードの 13 件すべて                                                          | `toBe("partly-cloudy")`（`cloudy`）                                                                                    | 13 件落ちた                             |
| 26   | `weatherCode.ts` 37 行目               | 想定外の天気の説明は空文字                                                                              | `toBe("")`（快晴の説明）                                                                                               | 1 件落ちた                              |
| 27   | `hourlySelection.ts` 66 行目           | JST の今日を選び now が UTC では前日のとき…                                                             | 185 行目の `expect(times).toEqual([...])`（JST 00:00 の分が入り、翌日分が抜けた。差分は 1 件ずつ）                     | 1 件落ちた                              |
| 28   | `hourlySelection.ts` 10 行目           | JST の今日を選び now が UTC では前日のとき…                                                             | 185 行目の `toEqual`（変異 27 と同じ差分）                                                                             | 1 件落ちた                              |
| 29   | `hourlySelection.ts` 36 行目           | JST の今日を選び now が UTC では前日のとき…                                                             | 185 行目の `toEqual`（25 件目が余分に入った）                                                                          | 1 件落ちた                              |
| 30   | `hourlySelection.ts` 44 行目           | JST の今日を選び now が UTC では前日のとき…、と既存の「今日を選択した場合は現在時刻以降を24件まで返す」 | 185 行目の `toEqual`（`now` ちょうどの分が抜け、翌日分が 1 件増えた）と、既存の 110 行目の `toHaveLength(20)`（19 件） | 「JST の今日を選び」の 1 件だけが落ちた |
| 31   | `hourlySelection.ts` 8 行目            | isTodayForecastDate は選んだ日が無ければ false                                                          | 158 行目の `toBe(false)`（`true`）                                                                                     | 1 件落ちた                              |
| 32   | `hourlySelection.ts` 17 行目           | getDefaultSelectedForecastDate は日付が無ければ null                                                    | 162 行目の `toBeNull()`（`"2026-02-10"`）                                                                              | 1 件落ちた                              |
| 33   | `usePreloadWeather.ts` 23 行目         | 保存された地点があれば、その座標で 1 回だけ取得してキャッシュする                                       | 87 行目の `mockCacheWeatherData` の `toHaveBeenCalledWith`（35.6762, 135.5）                                           | 1 件落ちた                              |
| 34   | `usePreloadWeather.ts` 24 行目         | 保存された地点があれば…                                                                                 | 87 行目の `toHaveBeenCalledWith`（34.69, 139.6503）                                                                    | 1 件落ちた                              |
| 35   | `usePreloadWeather.ts` 28 行目         | 保存された地点があれば…                                                                                 | 87 行目の `toHaveBeenCalledWith`（35.6762, 139.6503）                                                                  | 1 件落ちた                              |
| 36   | `usePreloadWeather.ts` 32 行目（消す） | 取得に失敗したら、キャッシュせず警告だけを出す                                                          | 105 行目の `warnSpy` の `toHaveBeenCalledWith`（呼ばれなかった）                                                       | 1 件落ちた                              |
| 37   | `usePreloadWeather.ts` 39 行目（消す） | 1 秒たつ前にアンマウントすると取得しない                                                                | 122 行目（アンマウントの後）の `not.toHaveBeenCalled()`（1 回呼ばれた）                                                | 1 件落ちた                              |
| 38   | `usePreloadWeather.ts` 37 行目         | 1 秒たつ前にアンマウントすると取得しない                                                                | 116 行目（999ms 進めた時点）の `not.toHaveBeenCalled()`（1 回呼ばれた）                                                | 1 件落ちた                              |
| 39   | `usePreloadWeather.ts` 27 行目         | 保存された地点があれば…                                                                                 | 94 行目の `mockFetchWeatherData` の `toHaveBeenCalledWith(34.69, 135.5, true)`（35.6762, 139.6503, true）              | 1 件落ちた                              |

変異 37 と 38 は同じテストで落ちるが、落ちた `expect` の行（122 行目と 116 行目）で見分けられた。変異 35 と 39 も同じテストで落ち、35 はキャッシュの確認（87 行目）、39 は取得の確認（94 行目）で見分けられた。

全部の変異の後、本番の 3 ファイルは控えと一致し、`git diff` の本番のコードの変更は `weatherCode.ts` の雪の判定だけだった。3 ファイルのテストは 44 件すべて通った。

### 検証

`npm run verify` は終了コード 0 だった。Jest は 1363 スイート・7459 件がすべて通った。

## 実装の後に変わった点

- SRP の確認の第 1 周で、`hourlySelection.test.ts` に足した 3 件がファイルの末尾にまとまり、同じ関数の既存のテストから離れていると分かった。テストの本文は変えずに、「isTodayForecastDate は選んだ日が無ければ false」を「isTodayForecastDate は今日かどうかを判定する」の直後へ、「getDefaultSelectedForecastDate は日付が無ければ null」を「today がなければ先頭日付を返す」の直後へ、「JST の今日を選び…」（前のコメントを含む）を「今日以外を選択した場合は…」の直前へ移した。上の「実装の結果」の行番号は実装時点のもの。移した後の行番号は、変異 27〜30 で落ちる `expect` が 144 行目（変異 30 の既存のテストは 120 行目）、変異 31 が 23 行目、変異 32 が 45 行目。移した後に変異 27〜32 を入れ直し、落ちた件数は実装時点と同じ（変異 30 が 2 件、それ以外が 1 件）、`-t` で単独に実行しても狙いのテストが落ちることを確かめた。書き戻した後、本番の `git diff` は `weatherCode.ts` だけだった。
- SRP の確認の第 2 周で、`usePreloadWeather.test.tsx` の名前と前提を確かめている中身に合わせた。上の Task 3 のコードと「実装の結果」の名前・行番号は実装時点のもの。
  - 「1 秒たつ前にアンマウントすると取得しない」を「1 秒たつまでは取得せず、その前にアンマウントすると後で時間が進んでも取得しない」に、既存の「事前ロードは東京の座標で…」を「保存された地点が無ければ、東京の座標で…」に改名した。
  - 「取得に失敗したら…」に `expect(logSpy).not.toHaveBeenCalled()` を足し、名前を「キャッシュも成功のログもせず警告だけを出す」にした。
  - 保存された地点のケースで、取得の結果を `location: "大阪"` にしてキャッシュにそれが渡ることを確かめるようにした（`beforeEach` の東京のデータを使っていた）。
  - `beforeEach` の `resetAllMocks` で消える工場関数の既定（`getPreferredWeatherLocation: jest.fn(() => null)`）を `jest.fn()` にし、既定を `beforeEach` だけに置いた。
  - 直した後、変異 33〜39 を入れ直し、どれも狙いのテストの 1 件だけが落ちる（落ちる `expect` は 33〜35 が 93 行目、36 が 111 行目、37 が 129 行目、38 が 123 行目、39 が 100 行目）こと、`-t` で単独に実行しても落ちることを確かめた。本番の `usePreloadWeather.ts` に差分は無い。
