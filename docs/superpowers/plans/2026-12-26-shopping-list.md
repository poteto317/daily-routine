# 買い物リストの実装プラン

> **For agentic workers** Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**目的**　買うもの、繰り返しの提案、いつか買う製品の比較と実際の購入履歴を一つの機能として提供する。

**構成**　`src/features/shopping/`（以下、機能内パスはこのフォルダからの相対）に日付計算、入力検証、品目の更新、保存、UI を分ける。既存の利用者別ストレージと同期レジストリを使い、メニューから遅延読み込みする。提案は買い物リストを開いたときだけ表示する。

**技術**　Next.js App Router、React、TypeScript、Tailwind CSS、Jest、Testing Library、Playwright。新しい依存は追加しない。

**設計**　[買い物リストの設計](../specs/2026-12-26-shopping-list-design.md)

## 共通の制約

- 繰り返しの間隔は1〜3650日。日本時間の暦日を比較し、加減算には既存の `addDaysToDateKey`、`toUtcDate` を使う。
- 金額は未入力と0円を区別する。購入予定と実績は独立させる。Todo と家計簿へは書き込まない。
- 各段階でテストを先に作り、`npm test -- --runInBand <対象名>` の失敗を確認し、実装後に同じテストを通す。レビュー後に各責務とテストを同じコミットにし、依存順に積む。
- 知見は L-001, L-002, L-018, L-036, L-047, L-056, L-057, L-062, L-459, L-467, L-470, L-474, L-538, L-653, L-857, L-921, L-1066, L-1081, L-8229 を反映する。

## レビューの重点

1. 期限直前に見送ると通常の予告期間に入っていても即時に再表示されない。
2. 年越し・うるう日・バックグラウンドからの復帰で「今日」がずれない。
3. 価格なし、0円、同日購入、後日の訂正で履歴・集計・次回の間隔が一致する。
4. 取り消し、別タブでの変更、利用者切替、保存失敗で別のデータを失わない。
5. 不正 URL、入れ子の壊れた記録、重複 ID や旧同期データで既存データを書き換えない。

### Task 1: 提案日と購入間隔

- [x] `__tests__/schedule.test.ts` に、14日間隔の2日前から提案、見送り後17日かつ3日後まで非表示、10日・18日後の購入で12日・16日、同日・初回・固定モード、1日・3650日の限界、年越し・うるう日を追加して失敗を確認する。
- [x] `schedule.ts` で `Schedule = { days: number; due: string; automatic: boolean; deferred: boolean }` と `isSuggested(schedule: Schedule, today: string): boolean`、`defer(schedule: Schedule, today: string): Schedule`、`afterPurchase(schedule: Schedule, date: string, previousDate?: string): Schedule` を実装する。設計の端数処理・上限を使う。
- [x] 対象テストと UTC 指定の同じテストを通す。

### Task 2: 品目の構造と取り込みの検証

- [x] `__tests__/validation.test.ts` で実在しない日付、非整数・安全範囲外の円、空欄、0円、制御文字・認証情報付きやスクリプトの URL、ID 重複、破損した候補と履歴を検査する。
- [x] `types.ts` に `ShoppingItem`、`ItemDraft`、`Offer`、`Purchase` を置く。種別は `once | repeat | wish`。品目に id・name・note・kind・schedule・done・offers・purchases・updatedAt を保持する。購入時は固有 ID・日付・品名・種別・製品・店・実績額・購入前後の予定を残す。
- [x] `validation.ts` に `isShoppingList(value: unknown): value is ShoppingItem[]` を作る。検証は入力、保存、同期、転送で共有する。URL は `new URL` で正規化した HTTP(S) だけを利用する。件数・順序の整合性と ID の一意性を検証してテストを通す。

### Task 3: 購入と履歴の操作

- [x] `__tests__/purchases.test.ts` で購入時の値の固定、未入力と0円の扱い、価格集計、同日追加、初回購入、繰り返しの見送り解除、取り消し時に購入後の予定変更を保持する例をテストする。
- [x] `purchases.ts` に `recordPurchase(item: ShoppingItem, entry: PurchaseInput): ShoppingItem`、`undoLatest(item: ShoppingItem): ShoppingItem`、`priceSummary(purchases: Purchase[])` を置く。履歴は新しい順に先頭追加。最終価格・最小・平均は金額があるものに限る。訂正で当時の品名やスケジュールを変えない。
- [x] 購入時の確定と取消のテストを通す。単発といつか買う品を履歴から再開する操作も検証する。

### Task 4: 利用者別保存と変更検知

- [x] `__tests__/storage.test.ts` に別利用者、別タブ更新、読み込み失敗と破損、容量不足、更新時刻だけの失敗、再読込のケースを作る。
- [x] `storageKeys.ts` と `src/lib/storage/userDataKeys.ts` に専用キーを登録する。`storage.ts` の `readShoppingItems(): ShoppingItem[]` は欠落のみ空を返す。`saveShoppingItems(items: ShoppingItem[]): void` は検証し `setStorageItem` で保存する。書き込み直前に利用者と元の品目を照合し、他品目を保持する。失敗時は保存済みか照合して再追加を防ぐ。
- [x] `useShopping.ts` は `useSyncExternalStore` で安定したスナップショットを読み、同一タブ・他タブ・復帰時に更新する。日付は JST、日付変更時に再評価する。購読解除と保存失敗をテストする。

### Task 5: 同期と設定の転送

- [x] `src/features/sync/__tests__/featureRegistry.test.ts` と `src/features/settings/__tests__/` で、購入と候補の往復、データ有無、欠落・空配列・不正値、復元前に他のキーを変えないことを検証する。
- [x] `src/features/sync/sync/{types,featureRegistry,shoppingSyncData}.ts` で `shoppingItems: ShoppingItem[]` の収集・復元・データ有無判定を実装する。書き込み前に不正データを拒否する。フィールド欠落時にも保持する端末のデータを先に検査し、破損時は他の項目も復元前に止める。既存の型付きフィクスチャとレジストリの網羅検証を更新する。
- [x] `src/features/sync/sync/remoteStatus.ts` と `src/features/sync/__tests__/{remoteStatus,watchRemote}.test.ts` で、読み取りエラー時に未同期を維持し利用者へ知らせること、監視自体と後続の購読者への通知は止まらないことを確認する。
- [x] `src/features/settings/state/{transferGroupKeys,dataTransferGroups}.ts` と `src/features/settings/locales/ja.json` に「買い物リスト」を追加し、復元前に配列全体を検証する。同期・転送・消去の関連テストを通す。

### Task 6: 追加、編集、製品候補と購入フォーム

- [x] `__tests__/forms.test.tsx` で品名のみの作成、種別変更、手動の期日優先、間隔だけの変更、見送りの維持・解除、固定モード、IME、不正入力とキャンセルを検証する。
- [x] `ItemForm.tsx` は品名とメモ、種別、日数・次回・自動調整を `ItemDraft` として渡す。初回は今日に購入間隔を加えた日を提示する。購入歴があれば最新の購入日を基準に再計算し、直接入力した日付を優先する。
- [x] `OfferForm.tsx` と `PurchaseForm.tsx` を作成し、製品・購入先・予定額・URL・メモの候補編集と、実績額未入力の購入、日付の上下限、価格と店の訂正、購入後の予定を確認する。案内と共通スタイルは `locales/ja.json`、`formFields.tsx` など機能内で共有する。フォームテストを通す。

### Task 7: 空の初期状態と Todo からの独立

- [x] `__tests__/ShoppingPage.test.tsx` と `e2e/shopping-list.spec.ts` で、初回は空、Todo が既にあっても取り込まず、買い物の追加・購入で既存の Todo の内容が変わらないことを検証する。
- [x] 利用者の指定に従い、初期案のコピー画面・元項目の参照を除き、Todo の保存・メニュー表示を維持する。

### Task 8: リスト、詳細、価格の比較

- [x] `__tests__/ShoppingPage.test.tsx` に各一覧、追加・編集・削除、製品候補の比較と購入、繰り返しの提案と見送り、再表示後の履歴、訂正・取り消し、失敗時の下書き保持と二重操作の検証を追加する。
- [x] `ShoppingList.tsx`、`ShoppingDetail.tsx`、`ShoppingPage.tsx` で一覧と詳細の切り替え、提案・操作と保存結果、購入履歴・最安値・平均・最新価格を表示する。対象 ID を使ってフォームを切り替え、利用者・対象の変化を保存前に検査する。
- [x] 日付変更・別タブと利用者切替のテストを含め、この機能の全テストを通す。

### Task 9: メニューと表示設定

- [x] ページ切替・表示設定・並び順の既存テストと `src/hooks/__tests__/shoppingMenu.test.ts` と `__tests__/ShoppingPage.test.tsx` で、開閉、非表示設定、件数、JSTの日付境界を確認する。
- [x] `src/types/pageType.ts`、`src/features/routine/pages/pageLoaders.ts`、`src/config/locales/ja.json`、`src/hooks/{headerMenuOrder,staticHeaderMenuItems}.ts`、`src/types/routine/settings.ts`、`src/features/settings/state/{constants,resolveVisibleFeatures}.ts` に `shopping-list` と表示キー `shoppingList` を登録する。
- [x] 買い物リスト以外の画面には提案を出さない。提案の対象があってもホームには表示しないことと、再度買い物リストを開けば提案が表示されることをテストする。

### Task 10: 動作確認と利用手順

- [x] `e2e/shopping-list.spec.ts` に匿名のローカル疑似ログインで、繰り返しの追加、リスト内だけでの提案、見送り、早期購入での短縮、手動での固定、購入・価格訂正、候補、再読み込み、Todo の保全、非表示と JSON からの復元を追加する。実データを使わない。
- [x] `docs/04-reference/features.md`、`docs/03-testing/test-matrix.md` に日数の例、実績額の扱い、全端末更新・バックアップ手順とテスト項目を追記する。
- [x] `npm run verify`、`npm run test:e2e`、`npm run verify:icons`、循環検査を実行する。幅320px・390px・PC、ダークモード、キーボード、購入作業で家計簿が不変なことを確認する。

検証後は dev-flow-kit に従い責務ごとにレビュー・コミットし、1件のPRにまとめる。
