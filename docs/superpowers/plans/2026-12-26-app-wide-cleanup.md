# アプリ全体のリファクタリング 実装プラン

**Goal:** 挙動を変えずに、重複・責務の混在・依存方向の違反・未使用コードを減らし、候補が無くなるまで続ける。

**設計書:** [アプリ全体のリファクタリング 設計書](../specs/2026-12-26-app-wide-cleanup-design.md)

**Tech Stack:** TypeScript / Next.js / Jest / Firebase Functions

## 共通の手順と注意

1. 変える箇所を固定しているテストがあるかを確かめる。無ければ、変更前のコードで通るテストを先に足す。
2. 直す。消すときは、消す前に全体で参照を調べる。
3. 関係するテストと、変えたファイルへの `npx eslint --max-warnings 0` と `npx prettier --check` を実行する。
4. 消すテストは、消す前に「消す検証」と「残るテスト」の対応を 1 件ずつ照合し、報告に書く。
5. 見送った判断と、`docs/` で直しが要る箇所は、報告に書く。設計書・プラン・`architecture.md`・`test-coverage-map.md` は、4 つの作業では変えない。

気をつける知見:

- **L-224**: 式をまとめるとき、元の式が暗黙に持つ正規化（trim、空の扱い）を落とさない。
- **L-296**: テストを移す・消すときは、消えた検証を 1 件ずつ照合する。
- **L-309**: しない判断は、理由ごと設計書に残す。
- **L-717**: テストを直した後の未使用 import は lint で落ちる。
- **L-8166**: 共通の検査関数に替えた呼び出し側は、エラーの文言もテストで固定する。
- **review-lessons 7-4**: 本番から使われない公開は消し、テストは本来のモジュールから import する。

並行して進める 4 つの作業は、触るファイルを分ける。型チェックと全テストは、4 つが揃ってから実行する。

## 作業 1: Functions・ツール・設定

触る範囲: `firebase-functions/`、`tools/`、ルートの設定ファイル、`package.json`、`README.md`、`docs/03-testing/README.md`（`verify:fast` の内訳）、`docs/02-development/review-lessons.md` のパス。型だけのファイルを増減したら `jest.config.ts` の一覧も直す。

- [ ] A1 共有する純粋関数を `date-utils/`・`images/`・`auth/` へ移す
- [ ] A2 スナップショット本文の参照を 1 関数にする
- [ ] A3 `test:tools` を足し、`verify:fast` から呼ぶ
- [ ] A4 使われない `BugReport` 型を消す
- [ ] A5 400 エラーの生成を揃える（文言と `code` をテストで固定する）
- [ ] A6 `replaceExpense` の月またぎを組み合わせにする
- [ ] A7 画像のフォルダと base64 の検査をまとめる
- [ ] A8 使われない再公開を消す
- [ ] A9 残骸を消す

## 作業 2: 同期・設定・共通層

触る範囲: `src/features/{sync,settings,auth,account-admin,test-matrix}`、`src/{config,hooks,layouts,types}`、`src/lib/firebase-modules`、`src/lib/storage/core-modules`、`src/lib/serviceWorkerRegistration.ts` と `src/lib/__tests__/serviceWorkerRegistration.test.ts`（移動）。

- [ ] B1 ローカル更新時刻のキーと処理を 1 モジュールにする
- [ ] B2 設定の数値範囲を 1 つの表にする（全項目の下限・上限とその外側をテストで固定する）
- [ ] B3 使われない config を消す
- [ ] B4 同期の確認文を `hooks` へ移す
- [ ] B5 `serviceWorkerRegistration` を `lib` へ移す
- [ ] B6 Firestore の参照を 1 ファイルにまとめる
- [ ] B7 月別履歴の保存形・読み込み・消す月をまとめる
- [ ] B8 Todo と運動記録の同期を `syncFieldEntry` で書く（保存の順序をテストで固定する）
- [ ] B9 共通関数への置き換えと `PageType`
- [ ] B10 account-admin の未使用を消す
- [ ] E この範囲の使われない入口を消す

## 作業 3: 記録・統計系の機能

触る範囲: `src/features/{routine,journal,calendar,statistics,weight-tracker,work-tracker,workout-tracker,pomodoro}`、`src/lib/storage/index.ts`、`src/lib/storage/exports/`、`src/lib/storage/__tests__/exports.test.ts`、`src/lib/__tests__/storage.*`、`src/lib/dateKey.ts`・`src/lib/calendarMonth.ts` とそのテスト（新規）。`dateKeyWeek.ts` の `toUtcDate` と `addDaysToDateKey` は変えない。Functions 側の同じ判定は `date-utils/dateFormats.ts` にある（コメントで参照する場合）。`@/lib/storage` は、範囲の外で使う `getRoutines`・`getSettings`・`formatDuration` を残す。

- [ ] C1 履歴の対象を `shouldShowRoutineForDate` で選ぶ
- [ ] C2 日付キーの実在判定を `src/lib` に置く（0〜99 年、うるう日、形式違いをテストで固定する）
- [ ] C3 暦月の計算を `src/lib` に置く
- [ ] C4 曜日ごとの展開を 1 関数にする
- [ ] C5 フォームの空の状態と入力の反映をまとめる
- [ ] C6 使われない保存・集計・通知の関数を消す
- [ ] C7 受け取り手の無い戻り値と層を消す
- [ ] C8 使われない関数と型の公開を消す
- [ ] C9 小さい重複を直す
- [ ] C10 `@/lib/storage` の再公開を絞る
- [ ] E この範囲の使われない入口を消す

## 作業 4: 買い物・家計簿・Todo・食事・プリセット

触る範囲: `src/features/{shopping,budget,todo-lists,meal,preset}`、`src/lib/isDay.ts` と `src/lib/__tests__/isDay.test.ts`（新規）。インデントの上限の定数は、Functions のコメントが指す `todoListItemStructureMutations.ts` に置く。

- [ ] D1 Todo リスト管理のフォームと名前の編集を共通フックに替える
- [ ] D2 `isDay` を `src/lib` へ移す
- [ ] D3 食事の未使用の経路を消す
- [ ] D4 インデントの上限と未設定の扱いを揃える
- [ ] D5 共通関数に替える
- [ ] D6 食事の種類の表記を辞書にまとめる
- [ ] D7 参照の無い型の公開を消す
- [ ] E この範囲の使われない入口を消す

## 仕上げ

- [ ] 4 つを合わせて、全テスト、lint、型チェック（`typecheck` と `typecheck:functions`）、Prettier、`npm run test:tools`、日付境界テスト、ビルド、CSP とプリキャッシュの検査を実行する
- [ ] 消したテストの検証が、残るテストにあるかを、各作業の対応表で確かめる
- [ ] `architecture.md` を B1・B5・B6・B7・C2・C3・C10・D2 に合わせて直し、`test-coverage-map.md` の消した・移したテストのパスを直す。`docs/02-development/`・`docs/03-testing/`・`docs/04-reference/` に、消した名前が残っていないかを検索する
- [ ] 本番から参照の無い公開を、機械的な走査で調べ直す
- [ ] 全領域を調べ直し、基準を満たす候補が 0 件になるまで、設計書への追記・修正・検証を繰り返す
