# 天気先読みが新鮮なキャッシュを無視しない設計

- 対象カード: スクラムかんばん #65
- 作成日: 2026-12-12
- 基準: main

## 背景

`usePreloadWeather` はマウント 1 秒後に、キャッシュ鮮度を見ず `fetchWeatherData(..., true)` を呼ぶ。成功時は Open-Meteo のあと Nominatim 逆引きが走り、外部へ最大 2 リクエストになる（予報 `!ok` / throw のときは逆引きまで行かない）。既存の `getCachedWeatherData`（`WEATHER_CACHE_DURATION` = 30 分）は先読みでは使われていない。

## 決めたこと（推奨案を採用）

1. **先読みは新鮮な時間別キャッシュがあるときだけ外部取得をスキップする。**  
   - `getPreferredWeatherLocation`（無ければ東京）の座標でキャッシュを見る。  
   - スキップ条件（すべて満たす）:  
     - `timestamp` が有限な数値で、`Date.now() - timestamp <= WEATHER_CACHE_DURATION`  
     - 緯度経度が `LOCATION_DIFF_THRESHOLD`（0.5°、`>` なので 0.5 ちょうどは HIT）以内  
     - `hourly` が配列かつ `hourly.length > 0`  
   - `getCachedWeatherData` が返す値だけに頼らず、先読み用に上記を明示判定する（`timestamp` 欠落の無期限 HIT を先読みスキップに使わない）。既存 `getCachedWeatherData` の欠落挙動の修正は非対象。

2. **逆引き（Nominatim）は場所キーでキャッシュする。**  
   - `getLocationName` 内で localStorage（キー名: `weather_location_name_cache`）に保存。  
   - キーは緯度経度を小数 2 桁に丸めた文字列。  
   - TTL は `WEATHER_CACHE_DURATION`（30 分）。  
   - **住所フィールドから地名が取れたときだけ保存**する。座標フォールバック文字列やエラー時は保存しない。  
   - 先読みスキップ時は `fetchWeatherData` ごと呼ばないので逆引きも走らない。  
   - 逆引きキャッシュが効く本番経路は、天気キャッシュを見ずに `getLocationName` する **現在地ロード**と **希望地点リセット後ロード**（`pageStateActions`）も含む。完了条件に入れる。

3. **非対象:** Open-Meteo HTTP キャッシュ、`getCachedWeatherData` の timestamp 欠落修正、TTL を数時間へ変更、先読みタイマー間隔の変更。

## 完了条件

- 新鮮な時間別キャッシュがあるとき、先読みが `fetchWeatherData` を呼ばない（テスト）。  
- 逆引きキャッシュ HIT 時、Nominatim を呼ばない（`getLocationName` のテスト）。  
- 現在地／希望地点リセット経路でも逆引きキャッシュが効くこと（結合または `getLocationName` 単体で固定すれば足りる）。
