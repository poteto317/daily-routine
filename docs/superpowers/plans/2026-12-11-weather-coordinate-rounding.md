# 天気 API 座標丸め Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [x]`) syntax.

**Goal:** Open-Meteo / Nominatim へ送る緯度経度を小数点以下 2 桁に丸める（#54）。

**Architecture:** `roundCoordinate(n) => Number(n.toFixed(2))` を共通化し、`buildForecastUrl` と `buildNominatimReverseUrl` の URL 組み立て直前だけに適用（`getLocationName` は URL 関数を呼ぶだけ）。期待 URL は全文リテラル（L-187）。

**Tech Stack:** TypeScript、Jest、既存 weather api テスト。

**設計書:** `docs/superpowers/specs/2026-12-11-weather-coordinate-rounding-design.md`

**知見:** L-187

---

## ファイルマップ

| ファイル | 役割 |
|---|---|
| `src/features/weather/api/roundCoordinate.ts`（新規） | `roundCoordinate` |
| `src/features/weather/api/request.ts` | forecast URL で丸め |
| `src/features/weather/api/nominatimUrl.ts` | `buildNominatimReverseUrl`（丸め込み） |
| `src/features/weather/api/location.ts` | `buildNominatimReverseUrl` を呼ぶ |
| `src/features/weather/__tests__/weather-api/roundCoordinate.test.ts`（新規） | R3 |
| `src/features/weather/__tests__/weather-api/fetchWeatherData.daily.test.ts` | R1。対象 `it("東京座標で正しいエンドポイントを呼び出し最大7日分に制限する")`（引数なし・デフォルト座標） |
| `src/features/weather/__tests__/weather-api/getLocationName.test.ts` | R2。対象 `it("座標と日本語指定を含む URL を User-Agent 付きで呼び出す")` |

---

### Task 1: 丸め関数と失敗する URL テスト（TDD）

- [x] `roundCoordinate`: `35.6762` → `35.68`、`35.674` → `35.67`
- [x] daily の対象 `it`: デフォルト入力は生のまま。期待を次の**全文**に差し替え（`toHaveBeenCalledWith` 第 1 引数）:
  `https://api.open-meteo.com/v1/forecast?latitude=35.68&longitude=139.65&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&forecast_days=7&timezone=auto`
- [x] getLocationName の対象 `it`: 入力 `LAT`/`LON` は生 `35.6762`/`139.6503` のまま。期待 URL 全文を
  `https://nominatim.openstreetmap.org/reverse?format=json&lat=35.68&lon=139.65&accept-language=ja`
  に差し替え（User-Agent ヘッダー期待は残す）
- [x] 実装前は上記 2 つの URL テストが red（期待差し替え直後）

### Task 2: 配線

- [x] `buildForecastUrl` / `buildNominatimReverseUrl` で `roundCoordinate` を呼ぶ
- [x] green
- [x] R4（一時破壊→red→戻して green。期待リテラルは書き換えない）:
  - 共有関数の丸め削除 → 両 URL 全文 red
  - 共有関数を `toFixed(3)` → 両 URL 全文 red（緯度 `35.68` 側で検出）
  - `buildForecastUrl` だけ生 → daily だけ red
  - `getLocationName` だけ生 → Nominatim だけ red

### Task 3: 確認

- [x] `npm test --` 該当パス、`npm run lint`
