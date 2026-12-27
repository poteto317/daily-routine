# 設定でのバージョン確認の実装計画（#155）

**目的**　スマホで現在のビルド ID を読み、公開中の版と同じかをその場で確認できるようにする。

**構成**　既存の自動確認と設定からの確認を `useAppUpdate` で一元管理する。通知を閉じた状態と版の判定を分け、クライアントの Context で設定に必要な情報だけを渡す。

**技術**　Next.js App Router、React、TypeScript、Tailwind CSS、Jest、React Testing Library。

**設計**　[設定でアプリのバージョンを確認する](../specs/2026-12-28-settings-version-design.md)

## 共通条件

現在の版は HTML のビルド ID、公開版は既存の `/api/version` を使う。確認では入力やタイマーを失わない。依存パッケージや永続化する項目を追加しない。実装と検証は以下の順で進め、レビュー後に責務単位でテストと一緒にコミットする。

## 確認の重点

- 確認の重複や遅れて届いた結果による巻き戻しを防ぐ（L-037、L-040、L-653）。
- 手動確認で新しい版を見つけても画面を再読み込みしない。
- 通信や本文の読み取りに失敗したら、直前の成功表示を消して再試行できる（L-054、L-7750）。
- 「あとで」は新しい版があるという判定を消さない。
- 狭い画面でも ID を省略せず、判定の変化を読み上げ対象にする（L-153、L-8443）。

## 1. 版の判定と確認の制御

対象は `src/features/app-update/`。

- [x] `__tests__/useAppUpdate.test.tsx` に手動確認、連打と自動確認の重複、再試行、通知を閉じた後の再確認、古い応答の破棄を追加する。`__tests__/versionApi.test.ts` に空白だけの版と本文の時間切れを追加し、変更前の失敗を確認する。
- [x] `types.ts` で確認状態を定義し、`versionApi.ts` で空白だけの値を拒否する。`checkAppVersion.ts` から一致・差分・取得失敗を返し、従来の未操作時の自動更新は自動確認に限定する。
- [x] `useAppUpdate.ts` で自動・手動共通の排他と古い結果の破棄を行う。従来の通知用の値に加え、`checkStatus` と安定した `checkForUpdates(): Promise<void>` を返す。表示中の版が変われば前の判定と進行中の処理を破棄する。
- [x] `npm test -- --runInBand src/features/app-update` で従来の更新・失敗・再試行も確かめる。

## 2. 設定と通知の連携

- [x] `src/features/settings/__tests__/SettingsPage.features.test.tsx`、`src/features/settings/__tests__/SettingsPage.version.test.tsx`、`src/app/__tests__/AppClientProviders.test.tsx` に版の受け渡し、設定を開いたときの確認、ボタン操作と結果、入力保持、ID 不明時のテストを追加し、未実装で失敗することを確認する。
- [x] `src/features/app-update/AppUpdateProvider.tsx` に Context と `useAppVersion` を用意する。`src/app/AppClientProviders.tsx` で `appVersion` を渡し、子要素より前に `AppUpdateNotifier.tsx` を置く。通知側は引数で渡された状態を表示し、確認処理は Provider で一度だけ起動する。公開する Provider とフックは `src/features/app-update/index.ts` を通す。通知テストは表示と操作を直接検証する。
- [x] `src/features/settings/components/AppVersionSection.tsx` を作り、`src/features/settings/SettingsPage.tsx` の先頭に配置する。文言は `src/features/settings/locales/ja.json` に定義し、欠損時、確認中、成功、失敗を区別する。
- [x] `npm test -- --runInBand src/features/app-update src/features/settings src/app/__tests__/AppClientProviders.test.tsx` を実行する。

## 3. 利用手順と最終確認

- [x] `README.md` と `docs/04-reference/features.md` に画面の場所、確認と更新の違い、失敗時の操作を記載し、`docs/03-testing/test-coverage-map.md` に検証の根拠を追加する。
- [x] `e2e/settings-version.spec.ts` にスマホ幅の再確認テストを追加する。ブラウザで 320px 幅と通常幅の表示、同じ版、新しい版、通信失敗、再確認を確かめる。ID 全文の折り返し、入力の保持、更新案内の操作を確認する。
- [x] `npm run verify` で lint、型、全テスト、ビルドと生成物を検証する。
