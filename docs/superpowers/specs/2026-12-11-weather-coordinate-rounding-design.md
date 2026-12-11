# 設計: 天気 API へ送る緯度経度の丸め

かんばん: [#54](https://scrum-board-ajs5phscdq-an.a.run.app/items/54?project=8)  
切り出し: [#83](https://scrum-board-ajs5phscdq-an.a.run.app/items/83?project=8) Nominatim 頻度・キャッシュ、[#84](https://scrum-board-ajs5phscdq-an.a.run.app/items/84?project=8) プライバシーポリシー明記

## 背景

Open-Meteo の forecast URL に、端末／保存地点の緯度経度を桁を落とさず入れている。第三者（Open-Meteo）のアクセスログに精度の高い位置が残りうる。`getLocationName` も Nominatim へ同じ生座標で `fetch` するが、現行 CSP の `connect-src` に Nominatim は無く本番ヘッダー下では届かない。丸めは両経路に同じ関数で適用し、CSP 緩和後も生座標が送られないようにする。

## 決めたこと（推奨案を採用）

1. **丸め桁**: 小数点以下 **2 桁**（約 1 km オーダー）。`Number(value.toFixed(2))`。
2. **適用箇所**: 第三者へ送る直前だけ。`buildForecastUrl` と `buildNominatimReverseUrl`（`getLocationName` から呼ぶ）。共通関数 `roundCoordinate` に閉じる。
3. **localStorage**: `weather_preferred_location` の保存桁はこのカードでは変えない。天気キャッシュキーは定数 `weather_cache` で、照合は `LOCATION_DIFF_THRESHOLD`（0.5 度）。送信丸めとは別。
4. **やらないこと**: Nominatim の頻度削減・キャッシュ（#83）、プライバシーポリシーへの送信先明記（#84）。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | 入力は生のまま（例: `35.6762` / `139.6503`）。`buildForecastUrl` の期待は URL 全文一致で区切りまで含む（例: `latitude=35.68&` / `longitude=139.65&`）。部分一致禁止 |
| R2 | Nominatim も同じ。入力定数は生、期待文字列だけ丸め後の全文。丸め関数で期待 URL を組まない |
| R3 | `Number(x.toFixed(2))` の例: `35.6762` → `35.68`、`35.674` → `35.67`（期待は区切り付き全文） |
| R4 | 共有関数の丸め削除／`toFixed(3)` → Open-Meteo と Nominatim の両方の全文一致が落ちる。呼び出し側だけ生座標に戻す変異 → その URL の全文一致だけが落ちる（L-187） |
| R5 | #83 / #84 は本カード外。変更する既存テスト: `fetchWeatherData.daily.test.ts`、`getLocationName.test.ts` |

## 完了条件

送信される座標が丸められていること。

## 知見

- L-187: 期待 URL は丸め関数に依存しないリテラル。変異はそのアサーションだけを落とす
