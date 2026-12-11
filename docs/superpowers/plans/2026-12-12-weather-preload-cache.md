# 天気先読みのキャッシュ利用 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans.

**Goal:** 新鮮な時間別天気キャッシュがあるとき先読みが外部 API を呼ばない。逆引きは場所キーでキャッシュする（#65）。

**Architecture:** 生の `weather_cache`（timestamp/lat/lon 付き）を読んでスキップ判定。`getCachedWeatherData` は timestamp を捨てるため先読み判定には使わない。`getLocationName` に localStorage キャッシュ。設計: `docs/superpowers/specs/2026-12-12-weather-preload-cache-design.md`。

**Tech Stack:** React hooks、localStorage、Jest  
**Branch:** `feat/weather-preload-cache`

## Global Constraints

- TTL: `WEATHER_CACHE_DURATION`。地点: `LOCATION_DIFF_THRESHOLD`（差 `>` 0.5 で外れ、0.5 ちょうどは HIT）。
- `getCachedWeatherData` の欠落 timestamp 挙動は触らない。
- コミットしない。

## File Structure

- Create: `src/features/weather/preload/shouldSkipWeatherPreload.ts` + `__tests__/shouldSkipWeatherPreload.test.ts`
- Create: `src/features/weather/preload/readRawWeatherCache.ts`（または skip 内で raw 読取）
- Modify: `usePreloadWeather.ts` + test
- Create: `src/features/weather/api/locationNameCache.ts`
- Modify: `api/location.ts` + `getLocationName.test.ts`

---

### Task 1: shouldSkipWeatherPreload（TDD）

入力: 生キャッシュ（`latitude`/`longitude`/`timestamp`/`hourly`）+ 希望 `latitude`/`longitude`。

- [x] true: 有限 timestamp、age <= DURATION、|Δlatitude|・|Δlongitude| が `>` 0.5 でない、`Array.isArray(hourly) && hourly.length > 0`
- [x] false: timestamp 欠落/非数、age > DURATION、差 > 0.5、hourly 非配列・空・欠落、raw 読取失敗・非オブジェクト（throw せず false）
- [x] 境界: age === DURATION → true、+1 → false、差 === 0.5 → true、0.5+ε → false

### Task 2: usePreloadWeather

- [x] `latitude = preferred?.latitude ?? TOKYO_LATITUDE`（longitude 同様）
- [x] raw 読取は throw しない。`shouldSkip` true なら `fetchWeatherData` 未呼出
- [x] false なら `fetchWeatherData(lat, lon, true)` + `cacheWeatherData`

### Task 3: locationNameCache

- [x] storage key: `weather_location_name_cache`；lookup: `${lat.toFixed(2)},${lon.toFixed(2)}`
- [x] HIT（age <= DURATION）で fetch しない；age === DURATION+1 は再取得
- [x] 壊れた JSON はミス扱いで fetch（catch で座標文字だけ返して終わらない）
- [x] 住所から地名が取れたときだけ保存；`setItem` 失敗は握って地名を返す
- [x] テスト beforeEach で `weather_location_name_cache` を removeItem
## 完了前チェック

- [x] 先読みスキップ / ミスのテスト
- [x] 逆引き HIT・非保存のテスト
