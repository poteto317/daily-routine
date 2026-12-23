# 天気の予報と地名を同時に取得し、予報を先に出す 実装プラン（#121）

設計: `docs/superpowers/specs/2026-12-23-weather-parallel-fetch-design.md`

各 Task は、テストを先に書いて失敗を確認してから実装する。

## Task 1: 取得（`src/features/weather/api/`）

1. `location.ts`: `fetch` に `AbortSignal.timeout(3_000)` を渡す。座標の表示を作る `getFallbackLocation` を `formatCoordinates` として公開する
2. `fetchWeatherData.ts`:
   - 予報の取得を `fetchForecast.ts` に分け、`AbortSignal.timeout(10_000)` を渡す。`fetch` と `response.json()` の両方を try に入れ、`TimeoutError` と `AbortError` は `WEATHER_STATUS_MESSAGES.fetchTimeout`（新しい文言）のエラーに変える
   - `fetchWeatherDataInStages` を足す。要求は予報、地名の順に、同じ処理の中で始める
   - `fetchWeatherData` は `fetchWeatherDataInStages` を呼び、`lateLocation` があれば待って地名を入れる
3. テスト（`__tests__/weather-api/`）:
   - 予報の応答の前に地名の要求が始まっている
   - 地名が未決のとき、`weatherData` は座標の表示で返り、`lateLocation` が後で地名になる
   - 地名が先に決まったとき、`lateLocation` は `null`
   - 予報の時間切れは専用のメッセージになる。地名の時間切れは座標になる。どちらも、応答が来ない場合と、本文の途中で止まる場合を確かめる
   - 時間切れは、`fetch` または `json()` を `TimeoutError` で拒否させて再現する。`AbortSignal.timeout` を spy し、`fetch` に渡した物と同じであることを確かめる。実際に中断されることは、応答しないサーバーと本文を途中で止めるサーバーを使い、Chromium で確かめる
   - 時間切れの秒数（予報 10 秒、地名 3 秒）で、要求ごとに新しい signal を作る
   - 地名の応答が無くても、`fetchWeatherData` は座標の表示で終わる
   - 地名が未決のまま予報が失敗したら、`fetchWeatherDataInStages` も `fetchWeatherData` もすぐ拒否する
   - 「地名 API は呼ばない」「呼び出しは 1 回」を確かめている既存のテストを、新しい動作に直す。`fetch` の引数を URL だけで照合しているテスト（`getLocationName`、`fetchWeatherData.daily`）には signal を足す
4. `api/index.ts` と `weather-api.ts` から `fetchWeatherDataInStages` を公開する

## Task 2: 予報の保存（`src/features/weather/cache/core.ts`）

1. `updateCachedWeatherLocation(weatherData, latitude, longitude, location)` を足す。保存された値の座標と `lastUpdated` が同じときだけ `location` を書き換え、`timestamp` は変えない。無い・違う・読めないときは何もしない
2. テスト: 書き換える場合、保存が無い場合、緯度だけ・経度だけ・`lastUpdated` だけが違う場合、壊れた JSON の場合、`timestamp` が変わらないこと
3. `cache/index.ts` と `weather-cache.ts` から公開する

## Task 3: 画面（`src/features/weather/page/`）

1. `loadWeatherByCoordinates` は `fetchWeatherDataInStages` を使い、予報を保存して `{ weatherData, lateWeatherData }` を返す。`lateWeatherData` は、地名が決まったら保存の地名を書き換え、地名を入れた予報を返す Promise。地名が座標のままなら `null` に解決する
2. `loadInitialWeatherState` と `loadCurrentLocationWeather` は `lateWeatherData` をそのまま渡す（保存から読んだときは `null`）
3. `useInitialWeatherState` に `replaceWeatherData(shown, next)` を足す。表示中の予報が `shown` と同じ参照のときだけ `next` に替える。初回の読み込みと「現在地を使用」の両方で、予報を表示した後に使う
4. テスト:
   - 地名を待たずにローディングが終わり、後で地名が差し替わる
   - 予報は、地名を待たずに座標の表示で先に保存される
   - 地名が決まると、保存した `weather_cache` の地名が変わる。待つ間に消すと書き戻されない（実際の localStorage で確かめる）
   - 地名が座標のままなら、表示も保存も変えない
   - 「現在地を使用」でも、座標の表示の後に地名が入る
   - 差し替えの前に現在地の予報へ変わっていれば、上書きしない
   - `fetch` の `TimeoutError` から、時間切れのメッセージが画面の状態に出る
5. 通信と保存をつなげるテストは、`fetch` だけを差し替える新しいファイル `__tests__/useWeatherPageState.lateLocation.test.tsx` に置く。戻り値の形が変わる既存のテスト（`page/` の各フックと `weather-page/`）も直す

## Task 4: 文書と計測

1. `docs/04-reference/features.md` の天気の節と、`docs/03-testing/test-matrix.md` の該当する項目の備考、`src/features/test-matrix/detailed-test-cases/group-05-09.ts` の 9-1 と 9-4、`docs/03-testing/README.md` の失敗経路のテストの表を更新する
2. 変更前（main の a0258e54）と変更後の本番ビルドで、予報と地名の応答をそれぞれ遅らせ、天気を開いてから予報が見えるまでを各 5 回測る。予報 500 ms に対し、地名が 500 ms、2 秒、応答なしの場合を比べる。`weather_cache` と `weather_location_name_cache` が無く、先読みの要求も出ていない状態で開く。5 秒までに見えなければ「表示されず」とし、5 秒より長い値として中央値に入れる。ブラウザの通信の差し替えで遅らせ、最高気温の文字が見えた時点を表示とみなす。結果は PR の本文に書く。計測の後に天気の実行コードを変えたら測り直す。3 つの場合とも中央値が短くなっていなければコミットしない

## 仕上げ

`npm run verify`、変更ファイルの prettier。
