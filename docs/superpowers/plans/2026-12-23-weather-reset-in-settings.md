# 現在地のリセットを設定画面へ移す 実装プラン（#117）

設計: `docs/superpowers/specs/2026-12-23-weather-reset-in-settings-design.md`

## Task 1: 設定のセクション

1. `src/features/weather/__tests__/WeatherLocationSettingsSection.test.tsx` を追加する（保存なしは無効と案内文、保存ありでリセットすると 2 つのキーが消え、完了の文言だけを表示してボタンが無効になる。「保存済みの現在地はありません」は出さない）。失敗を確認する
2. `locales/ja.json` に `locationSettings`（title、description、empty、reset、done）を追加し、`texts.ts` から公開する。`weatherStatus` の `resetLocation` と `locationReset` はここへ移す
3. セクションを実装する。保存の有無は `useSyncExternalStore` で読む（`subscribe` は別タブの変更を受ける `storage` イベントを購読、`getSnapshot` は真偽値、サーバー側は false）。同じタブの削除では `storage` イベントが出ないので、リセット後に完了の状態を更新して再描画し、保存の有無を読み直す
4. story を追加する
5. `index.ts` から公開し、`SettingsPage.tsx` で `state.visibleFeatures.weather` のときに表示する。設定画面のテストに表示と非表示を足す

## Task 2: 天気予報の画面から削除

1. 保存済みの現在地がある状態で天気の読み込み完了を待ち、画面にリセットのボタンが無いことを確かめるテストに書き換え、失敗を確認する
2. ボタン、props、フック、アクション、状態、`hasPreferredLocation`、`getWeatherResetLocationButtonLabel`、`createPreferredLocationResetErrorState` を削除し（`loadInitialWeatherState` 内の同名のローカル変数は表示文言の切り替えに使うので残す）、関係するテストと story を直す

## Task 3: 文書

`docs/04-reference/features.md` を直し、テストマトリクスの 9-3 にリセットのケースを足す。

## 仕上げ

`npm test`、`npm run lint`、`npm run typecheck`、`npm run build`、変更ファイルの prettier。
