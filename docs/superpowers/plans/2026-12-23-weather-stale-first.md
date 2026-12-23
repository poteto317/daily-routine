# 前回の天気予報の先行表示 実装プラン（#125）

設計: `docs/superpowers/specs/2026-12-23-weather-stale-first-design.md`

各タスクは、失敗するテストを先に書き、実装し、関係するテストを通す。コミットは最後にまとめて行う。

## タスク 1: 端末の予報の読み取り

- `cache/constants.ts`: `WEATHER_STALE_LIMIT = 12 * 60 * 60 * 1000`
- `cache/age.ts`（新規）: `getWeatherAge(timestamp: unknown, now: number): "fresh" | "stale" | "expired"`。数値でない・未来は `expired`、30 分以内は `fresh`、12 時間以内は `stale`
- `cache/dropPastDays.ts`（新規）: `dropPastDays(data: WeatherData, today: string): WeatherData | null`。日別は `date`、時間別は `time.slice(0, 10)` を文字列で比べる
- `cache/core.ts`: `getCachedWeatherData(latitude, longitude)` を、`{ weatherData, latitude, longitude, isStale } | null`（座標は保存したときの物） を返す形にする。期限切れでも削除しない。保存した日（`toJstDateKey(new Date(timestamp))`）が今日でなければ `dropPastDays` をかける。引数を省く呼び出しは無いので必須にする
- `preload/shouldSkipWeatherPreload.ts` も `getWeatherAge` を使う
- テスト: 30 分・12 時間の境界、未来と不正な時刻、場所の違い、日付をまたいだ場合とまたがない場合、時間別の除外、残る日が無い場合、削除しないこと

## タスク 2: 取得の共有と保存

- `api/fetchForecast.ts`: 取得中の要求を URL ごとに `Map` で共有し、終わったら（失敗も）消す
- `page/pageStateActions.ts` の `loadWeatherByCoordinates`: `isSelectedWeatherLocation(latitude, longitude)` が真のときだけ保存する。地名の差し替えは、保存済みの予報と一致するときだけ行うので変えない
- `selectedLocation.ts`（新規）: `getSelectedWeatherLocation()`（保存した現在地、無ければ東京）と `isSelectedWeatherLocation(latitude, longitude)`。先読みと画面にある東京の座標の重複もここにまとめる
- `usePreloadWeather.ts`: 画面と同じ `createWeatherPageLoadAction()` で取得し、予報が届いた時点で保存する
- テスト: 同時の取得が 1 回になる、終わった後と失敗の後は新しい要求、時間別の有無が違えば別の要求、場所を替えた後とリセットした後は保存しない、先読みの地名待ちの間に保存済み

## タスク 3: 画面の状態

- `page/types.ts`: `WeatherPageState` に `refreshStatus: "idle" | "refreshing" | "failed"` と `handleRefresh: () => void`
- `page/useInitialWeatherState.ts`: 端末の予報を同期的に読んで表示し、古ければ `refreshing` にして取得する。成功は、表示中の予報が始めたときの物と同じときだけ差し替えて `idle`、失敗も同じ条件で `failed`（予報が無ければ従来の `error`）。`handleRefresh` は、取得中（状態で判定）なら何もしない
- `handleRefresh` は、押した時点の `getSelectedWeatherLocation()` で取得する。予報が無いときは `isLoading: true`・`error: null` に戻す
- 30 分以内の予報で、地名が `formatCoordinates`（保存したときの座標）と同じなら、その座標の `getLocationName` を `lateWeatherData` にし、`updateCachedWeatherLocation` で端末も替える。古い予報では行わない（表示中の予報が別の物になり、更新の結果が捨てられるため）
- `page/viewStateActions.ts`: 現在地の成功で `refreshStatus: "idle"`
- テスト: 受け入れ条件 1〜7 の画面の動作。加えて、古い予報の地名が座標のままでも更新の成功と失敗が反映される、保存した座標が選択中の座標と少し違うときの地名、現在地の保存の後に予報だけ失敗したときの「更新する」が新しい場所を取る、再試行で読み込み中に戻る

## タスク 4: 表示

- `page/WeatherRefreshBanner.tsx`（新規。story も）: 文言と「更新する」ボタン。更新中は `aria-disabled`
- `page/WeatherPage.tsx`: `main` に `tabIndex={-1}` と ref、`role="status"` の領域を常設し、更新中か失敗のときだけ文言を入れる（保存した予報は effect の後に出るので、最初の描画では必ず空になる）。帯を消すとき、フォーカスが帯の中にあれば `main` へ移す。再試行で `main` にフォーカスを移してから取得する
- `locales/ja.json`: 文言を足し、`errorState.reload` を `retry`「再試行」にする。`ErrorState.stories.tsx` も合わせる
- テスト: 帯の文言、`aria-disabled` で要求が増えない、読み上げの領域が最初は空で、後から文言が入る、再試行と更新の成功の後のフォーカス、位置情報のエラーと帯が両方出る、ページを再読み込みしない

## 補足（タスクの整合）

- タスク 1〜4 は型と既存テストでつながっているので、続けて作り、最後にまとめて全体を通す。各タスクで、形の変わる既存テストを直す
  - 1: `cacheCore`・`weather-cache`・`pageStateActions`・`useInitialWeatherState`・`useWeatherPageState`
  - 2: `usePreloadWeather`・`weatherPageLoadAction`・`pageStateActions`・`WeatherPage.current-location`
  - 3: `viewStateActions`・`weatherPageStateResult`・`useWeatherPageStateComposition`
  - 4: `ErrorState`（テストと story）
- `fetchForecast.ts` に `resetPendingForecastsForTests` を作り、`testUtils.ts` の `resetWeatherApiMocks` から呼ぶ
- 画面の状態の型は `WeatherPageViewState`（`WeatherPageState` から操作の関数を除いた物）を 1 つ作り、4 か所に重複する `Omit` を置き換える。`weatherPageStateResult.ts`・`useWeatherPageState.ts`・`createInitialWeatherPageState` に `refreshStatus` と `handleRefresh` を足す
- `loadInitialWeatherState` は廃止し、端末の読み取りと取得を `useInitialWeatherState.ts` から直接呼ぶ。`TOKYO_COORDINATES` と `resolveInitialWeatherCoordinates` は `selectedLocation.ts` にまとめる
- 端末の読み取りは、これまでと同じく effect から始める非同期の関数の中で行う（描画中に `localStorage` を変えない。`react-hooks/set-state-in-effect` にも当たらない）
- 帯を消すときのフォーカスは、帯が DOM から外れる前、`useLayoutEffect` の後始末で判定する
- 帯の文言は、読み上げの領域と二重に読まれないよう `aria-hidden` にする。ボタンには付けない
- `formatCoordinates` と `getLocationName` を `weather-api.ts` から再公開する。`page/weatherPageLoadAction.ts` に保存の条件を渡す
- `fetchWeatherData` は本番の呼び出しが無くなるが、多くのテストの入口なので今回は残す
- 文書は `src/features/test-matrix/initialData.ts` の 9-5 と、`features.md` の「予報は 10 秒で打ち切り」の記述も直す
- 日付の判定のテストは、JST の 0 時の前後を UTC の時刻で与え、`TZ=UTC` でも 1 回流す

## タスク 5: 文書・計測・検証

- 設計の「更新する文書」を直す
- 計測: 変更前（main の先頭）と変更後のビルドで、1 時間前の予報を保存した状態から、起動 1 秒以内（先読みの前）に天気を開き、予報が見えるまでを Chromium で測る。保存は毎回入れ直し、開いた時点で予報の要求が 0 件だった回だけを使う。予報の応答 500 ミリ秒・2 秒、各 6 回を交互に行い、中央値を比べる。先読みの途中で開いたときの予報の要求の数も比べる。短くならなければコミットしない
- `npm run verify` と、変更したファイルの prettier
