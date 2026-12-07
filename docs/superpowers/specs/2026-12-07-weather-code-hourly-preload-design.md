# 雪のにわかの天気コードの変換の修正と、天気コード・今日の時間別予報・事前読み込みの地点のテスト 設計書

## 背景

天気の画面は、Open-Meteo の天気コード（WMO）を 5 種類の天気に変換し、時間別予報を選んだ日付で絞り込み、起動時に天気を先読みしてキャッシュする。2026-12-06 のカバレッジの確認で、次が、どのテストからも実行されていなかった（カード #47）。

- `src/features/weather/api/weatherCode.ts`（行番号は修正前）
  - `mapWeatherCodeToType`（4〜18 行目）: テストで通っているのは 0・1・2・3・61・71 だけ。12 行目（80〜82 のにわか雨）、13 行目（95〜99 の雷雨）、17 行目（どれにも当たらないときの既定値 `partly-cloudy`）が未実行。
  - `getWeatherDescription`（20〜37 行目）: 34〜35 行目（想定外の値の既定値 `""`）が未実行。
- `src/features/weather/page/hourlySelection.ts`
  - `getHourlyForecastsForDate`（59〜71 行目）: 66〜68 行目（選んだ日が今日のとき、今から先の予報を返す経路）が未実行。
  - `isTodayForecastDate`（4〜11 行目）の 8 行目（`selectedDate` が無い）と、`getDefaultSelectedForecastDate`（13〜19 行目）の 17 行目（日付が無い）の分岐の片側も未実行。
- `src/features/weather/usePreloadWeather.ts`
  - 23〜24 行目の、保存された地点を使う側の分岐（`preferredLocation?.latitude` が値を持つ側。行としては既存のテストで実行される）と、30〜33 行目（取得の失敗）が未実行。既存のテストは、保存された地点が無いとき（東京）だけを確かめている。

また、WMO の 85・86（雪のにわか。Snow showers slight / heavy）は、どの範囲にも当たらず既定値の `partly-cloudy`（「晴れたり曇ったりです。」）になる。最初のコミット（28c979b）から同じで、コードに意図を示すコメントも無い。カードは「意図でなければ変換を直す」としており、2026-12-07 に利用者へ確かめて、`snowy` に直すと決めた。霧（45・48）は今の `partly-cloudy` のまま固定する。

JST と UTC の日付の境界で時間別予報を取り違えたり、天気の表示を誤ったりしても気づけない。テストを足して固定し、雪のにわかの変換だけを直す。

## 決めたこと

1. **本番のコードは、雪のにわか（85・86）の変換だけを直す。** `weatherCode.ts` の 9 行目の雪の判定に 85〜86 を足し、次の形にする（prettier で 3 行になり、以降の行番号が 2 つずれる）。

   ```ts
   if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
     return "snowy";
   }
   ```

   先に、85・86 が `snowy` になることを確かめるテストを書き、直す前に落ちることを確かめてから直す。霧（45・48）は、カードの指示どおり今の値（`partly-cloudy`）として固定する。ほかの本番のコードは変えない。

2. **天気コードの変換は `api.index.test.ts` に `describe("weatherCode")` として足す。** 範囲の両端（1・2・3、51・67、71・77、80・82、85・86、95・99）を `it.each` で並べる。範囲の両端を置くので、範囲を内側へ縮める変異を見分けられる。範囲を外側へ広げる変異を見分けるため、範囲のすぐ外の値（4・50・68・70・78・79・83・84・87・94・100）も置く（L-616。両端だけでは片方向しか見分けられない）。これらと、どれにも当たらない値（45・48）は既定値 `partly-cloudy` として固定し、「今の値の固定」であることをテスト名に書く。`getWeatherDescription` に想定外の値（型の外の文字列を `as never` で渡す）を渡すと `""` になることを確かめる。

3. **今日の時間別予報は、選んだ日が JST の今日で、`now` が UTC では前日になる時刻で確かめる。** `now` は `2026-02-10T16:00:00.000Z`（JST では 2026-02-11 01:00）、選んだ日は `2026-02-11`。予報は `2026-02-10T15:00:00.000Z`（JST 2026-02-11 00:00）から 1 時間ごとに 48 件置く。期待は、`now` ちょうどの `16:00Z` から始まる 24 件で、最後は `2026-02-11T15:00:00.000Z`（JST 2026-02-12 00:00、翌日分）。これで次を見分けられる。
   - 今日の経路を外す（選んだ日の絞り込みになる）と、`now` より前の JST 00:00 の分を含み、翌日分を含まない。
   - 今日の判定を UTC の日付で行う（`toJstDateKey` を外す）と、今日と判定されず同じく選んだ日の絞り込みになる。
   - 24 件の上限を変える、`>=` を `>` にする（`now` ちょうどの分を落とす）と、件数か先頭が変わる。

   期待は時刻の配列（`map(({ time }) => time)`）を新しく書いたリテラルで比べる（先頭・末尾・件数を 1 つの比較で見る）。

4. **`isTodayForecastDate(null)` → `false`、`getDefaultSelectedForecastDate([])` → `null` は `hourlySelection.test.ts` に足す。** ただし、8 行目と 17 行目の確認を消す変異は等価（`null === "…"` は `false`、`[].includes(today)` は `false` で `dates[0] ?? null` は `null`）で、見分けられない。分岐を実行することと戻り値の固定が目的で、変異は戻り値を変えるもの（`return true`、`return today`）にする。

5. **事前読み込みは `usePreloadWeather.test.tsx` の既存の `describe` に足す。** `beforeEach` の `jest.clearAllMocks()` を `jest.resetAllMocks()` にする。`clearAllMocks` は `mockReturnValue` も `mockRejectedValueOnce` で積んだ値も消さず、後ろのテストへ漏れる（L-169）。`resetAllMocks` は工場関数に書いた実装も消すので、工場関数には既定を置かず（`getPreferredWeatherLocation: jest.fn()`。SRP の確認で `() => null` から変えた）、`beforeEach` で `fetchWeatherData` の戻り値と `mockGetPreferredWeatherLocation.mockReturnValue(null)` を決め直す。`console.log`・`console.warn` は `jest.spyOn(...).mockImplementation(() => {})` で黙らせ、`afterEach` で `mockRestore` する。
   - 保存された地点 `{ latitude: 34.69, longitude: 135.5 }` → 取得もキャッシュもその座標で、取得は 1 回だけ（東京では取得しない）。取得の結果はテストの中で `location: "大阪"` を返し、キャッシュにそれが渡ることを確かめる（SRP の確認で足した）。
   - 取得が失敗（`mockRejectedValueOnce`）→ キャッシュせず、`console.warn` が失敗のメッセージ（`WEATHER_CONSOLE_MESSAGES.preloadFailed`）とエラーで呼ばれる。
   - 999ms 進めた時点で取得していないことを確かめてからアンマウント → その後に時間を進めても取得しない。1 秒未満では取得しないことも合わせて固定する（遅延を縮める変異を見分ける。L-616 の境界の値）。

   非同期の取得の後を待つのは、既存のテストと同じく `waitFor` を使う。取得しないことの確認は、時間を進めた後に `await Promise.resolve()` で待ちを流してから見る。

## 代替

- **雪のにわかを今の値のまま固定し、直すかを別のカードで決める。** カードが「意図でなければ直す」としており、利用者が直すと決めた。採らない。
- **霧（45・48）も `cloudy` に直す。** カードは霧を「今の期待値を固定」としており、確かめたのは雪のにわかだけ。採らない。
- **天気コードのテストを新しいファイルにする。** カードが追加先に `api.index.test.ts` を名指ししている。採らない。

## 確かめるケース

1. `mapWeatherCodeToType`: 1 → `partly-cloudy`、2・3 → `cloudy`、51・67 → `rainy`、71・77 → `snowy`、85・86 → `snowy`（今回直す）、80・82・95・99 → `rainy`。
2. `mapWeatherCodeToType`: 45・48 と、範囲のすぐ外の 4・50・68・70・78・79・83・84・87・94・100 → `partly-cloudy`（今の値の固定）。1 の下端（8 行目の `code >= 1` を `code >= 2`）をずらす変異は、1 が既定値でも `partly-cloudy` になるので等価で、見分けられない。
3. `getWeatherDescription` に想定外の値 → `""`。
4. `getHourlyForecastsForDate`: 選んだ日が JST の今日で `now` が UTC では前日 → `now` から 24 件、翌日分を含む（決めたこと 3）。
5. `isTodayForecastDate(null)` → `false`。
6. `getDefaultSelectedForecastDate([])` → `null`。
7. `usePreloadWeather`: 保存された地点 → その座標で取得してキャッシュ、取得は 1 回だけ。
8. `usePreloadWeather`: 取得が失敗 → キャッシュも成功のログ（`console.log`）もせず、`console.warn` だけ。
9. `usePreloadWeather`: 999ms の時点では取得していない。その後アンマウント → 時間が進んでも取得しない。

## テスト

- ケース 1 の 85・86 は、直す前のコードで落ちる（`partly-cloudy` を受け取る）ことを確かめてから直す。
- 足した後、次でカードの挙げた行・分岐が実行されることを確かめる。
  `npx jest src/features/weather/__tests__/api.index.test.ts src/features/weather/__tests__/hourlySelection.test.ts src/features/weather/__tests__/usePreloadWeather.test.tsx --coverage --collectCoverageFrom='src/features/weather/{api/weatherCode,page/hourlySelection,usePreloadWeather}.ts'`
- 本番のコードに次の変異を 1 つずつ入れ、狙ったケースが落ちることを確かめる。手順は次のとおり（L-175・L-169）。
  - 変異を入れる前に、元のコードでテストが通ることを確かめる。
  - 行番号を指定して書き換える（`perl -i -pe 's/\Q<元>\E/<変異>/ if $. == N'`。行を消す変異は `perl -i -ne 'print unless $. == N'`）。
  - `diff` で狙いの行だけが変わったことを確かめてから実行する。
  - 失敗のメッセージで、狙った `expect` で落ちたことを確かめる。
  - ファイル全体の実行に加えて、`-t` で狙いのケースだけを実行しても落ちることを確かめる。
  - 書き戻した後、`cmp` で一致すること、テストが全部通ることを確かめる。

  `weatherCode.ts`（行番号は修正後。9 行目が雪の判定、13〜15 行目が雨の判定の条件（`if (` は 12 行目）、19 行目が既定値、37 行目が説明の既定値）の、範囲を縮める変異（ケース 1 の両端の値で落ちる）:

  1. 8 行目の `code === 1` を `code <= 2` にする → 2
  2. 8 行目の `code <= 3` を `code <= 2` にする → 3
  3. 9 行目の `code >= 71` を `code >= 72` にする → 71
  4. 9 行目の `code <= 77` を `code < 77` にする → 77
  5. 9 行目の `code >= 85` を `code >= 86` にする → 85
  6. 9 行目の `code <= 86` を `code <= 85` にする → 86
  7. 9 行目の ` || (code >= 85 && code <= 86)` を消す（直す前に戻す） → 85・86
  8. 13 行目の `code >= 51` を `code >= 52` にする → 51
  9. 13 行目の `code <= 67` を `code < 67` にする → 67
  10. 14 行目の `code >= 80` を `code >= 81` にする → 80
  11. 14 行目の `code <= 82` を `code <= 81` にする → 82
  12. 15 行目の `code >= 95` を `code >= 96` にする → 95
  13. 15 行目の `code <= 99` を `code <= 98` にする → 99

  `weatherCode.ts` の、範囲を広げる変異（ケース 2 のすぐ外の値で落ちる）:

  14. 8 行目の `code <= 3` を `code <= 4` にする → 4
  15. 9 行目の `code >= 71` を `code >= 70` にする → 70
  16. 9 行目の `code <= 77` を `code <= 78` にする → 78
  17. 9 行目の `code >= 85` を `code >= 84` にする → 84
  18. 9 行目の `code <= 86` を `code <= 87` にする → 87
  19. 13 行目の `code >= 51` を `code >= 50` にする → 50
  20. 13 行目の `code <= 67` を `code <= 68` にする → 68
  21. 14 行目の `code >= 80` を `code >= 79` にする → 79
  22. 14 行目の `code <= 82` を `code <= 83` にする → 83
  23. 15 行目の `code >= 95` を `code >= 94` にする → 94
  24. 15 行目の `code <= 99` を `code <= 100` にする → 100

  `weatherCode.ts` の既定値:

  25. 19 行目の `return "partly-cloudy";` を `return "cloudy";` にする → ケース 2
  26. 37 行目の `return "";` を `return WEATHER_DESCRIPTIONS.sunny;` にする → ケース 3

  `hourlySelection.ts`:

  27. 66 行目の条件を `false` にする（今日の経路を外す） → ケース 4
  28. 10 行目の `toJstDateKey(now)` を `now.toISOString().slice(0, 10)` にする → ケース 4
  29. 36 行目の `slice(0, 24)` を `slice(0, 25)` にする → ケース 4
  30. 44 行目の `>= now` を `> now` にする → ケース 4（既存の「今日を選択した場合は現在時刻以降を24件まで返す」も落ちる。20 件を期待して 19 件）
  31. 8 行目の `return false;` を `return true;` にする → ケース 5
  32. 17 行目の `return null;` を `return today;` にする → ケース 6

  `usePreloadWeather.ts`:

  33. 23 行目を `const latitude = TOKYO_LATITUDE;` にする → ケース 7
  34. 24 行目を `const longitude = TOKYO_LONGITUDE;` にする → ケース 7
  35. 28 行目を `cacheWeatherData(data, TOKYO_LATITUDE, TOKYO_LONGITUDE);` にする → ケース 7（取得は正しく、キャッシュの座標だけが違う）
  36. 32 行目（`console.warn`）を消す → ケース 8
  37. 39 行目の `return () => clearTimeout(timer);` を消す → ケース 9
  38. 37 行目の `1000` を `999` にする（遅延を縮める） → ケース 9（999ms 進めた時点の確認で落ちる。変異 37 はアンマウントの後の確認で落ち、落ちた `expect` で見分けられる）
  39. 27 行目を `const data = await fetchWeatherData(TOKYO_LATITUDE, TOKYO_LONGITUDE, true);` にする → ケース 7（キャッシュは正しく、取得の座標だけが違う。変異 35 と対）

- カバレッジのコマンドは 3 ファイルだけを実行するので、次は未実行と出るが範囲外とする。
  - `weatherCode.ts` の 29・31・33・35 行目（修正後。`getWeatherDescription` の各天気の説明）。`weather-api/` のテストで実行される。
  - `hourlySelection.ts` の 18 行目の `dates[0] ?? null` の `null` 側。17 行目で先に戻るので到達できない。
  - `weatherCode.ts` の 14・15 行目（修正後）は、v8 では行として実行済みに数えられ、分岐のカバレッジ（12 行目の `if` の条件のうち 2・3 つ目。14・15 行目）にだけ未実行が出る。分岐で確かめる。
- `npm run verify` を通す。

## 影響範囲

- 天気コード 85・86（雪のにわか）の表示が、「晴れたり曇ったり」から「雪」に変わる（日ごとの予報と時間別予報の両方。`mapForecasts.ts` が同じ変換を使う）。ほかの天気コードの変換は変わらない。
- それ以外はテストだけを足す。天気の API と保存先はモックなので、本物の Open-Meteo やキャッシュは確かめない（L-059）。

## 関係する知見

- L-169: `clearAllMocks` は `mockReturnValue` と Once で積んだ値を消さない。`resetAllMocks` にして `beforeEach` で決め直す（決めたこと 5）。
- L-175: 変異の前提（適用されたか、狙いの行だけが変わったか、落ちた理由が狙いどおりか）を確かめる。
- L-616: 範囲の両端と、すぐ外の値・境界の時刻（`now` ちょうど、JST と UTC で日付が変わる時刻、999ms）を置き、片方向だけの入力にしない。
- L-059: 偽物の取得と保存先では、本物の API と保存は確かめない。
