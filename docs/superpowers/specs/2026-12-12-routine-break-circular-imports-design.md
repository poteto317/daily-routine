# routine 循環 import 解消

かんばん #71。`find-import-cycles.mjs` が `src/features/routine` で検出する 3 循環を断つ。

## 1. 現状の循環

1. `helpers.ts` ↔ `helpersNotification.ts`  
   notification 側が `ROUTINE_NOTIFICATION_MESSAGES` / `getRoutineNotificationBody` を `helpers` から取る一方、`helpers` が notification を再エクスポートする。
2. `index.ts` → `HomePage` → `HomeContent` → `@/features/routine`（`RoutineForm`）
3. `index.ts` → … → `DraggableRoutineList` → `@/features/routine`（`SortableRoutineItem`）

## 2. 方針（推奨＝採用）

| 対象 | 決定 |
| --- | --- |
| ページ内のバレル import | 定義元の相対パスへ変更（機能内部はバレル禁止。L-504）。判定は specifier 完全一致 `from "@/features/routine"` / `from '@/features/routine'` のみ 0 件（`@/features/routine/components/...` のようなサブパスは対象外）。stories の `saveRoutines` は `../storage` へ |
| 通知文言 | `helpersNotificationMessages.ts` へ移し、`helpersNotification` と `helpers` の両方から import／再エクスポート。相互 import を断つ |
| 公開 API | `index.ts` / `helpers.ts` の再エクスポート名は維持。`ROUTINE_NOTIFICATION_MESSAGES` / `getRoutineNotificationBody` は helpers から再エクスポートするが、`index.ts` には足さない |
| 重い依存の持ち上げ | 文言モジュールのトップレベル import は `./locales/ja.json` のみ。`helpersSync`（`@/lib/firebase`）や他の重い辺を文言側へ上げない（L-7533「循環解消で重い import を持ち上げる」— Docker 指紋の同番号とは別項目） |

## 3. 非目標

- バレル自体の廃止
- helpers の大規模分割（presentation / sync は現状維持）
- 実行時挙動・文言の変更

## 4. 受け入れ

1. リポジトリルートで  
   `node <dev-flow-kit>/scripts/node/find-import-cycles.mjs src/features/routine`  
   が `cycles 0`。
2. `src/features/routine/{pages,components}/**/*.{ts,tsx}`（`__tests__` 除く）の import specifier が完全一致で `@/features/routine` のものが 0 件。サブパス import は禁止しない。
3. `helpersNotification.ts` が `./helpers` を import しない。
4. `helpersNotificationMessages.ts` のトップレベル import は `./locales/ja.json` のみ。
5. `sendBrowserNotification` のテストは `helpersNotificationMessages` を sentinel で `jest.mock` し、`Notification` が `sentinel.title` と `objectContaining({ body: sentinelBody, tag: routine.id })` で呼ばれることを断言する。既存の回数だけのテストでは文言モジュール経由を固定しない。
6. `helpers` から再エクスポートした `ROUTINE_NOTIFICATION_MESSAGES` / `getRoutineNotificationBody` が `helpersNotificationMessages` の同一参照であること。`index.ts` にはこの 2 名を足さない。
7. `pages/__tests__/DraggableRoutineList.test.tsx` の `jest.mock("@/features/routine")` を `@/features/routine/components/SortableRoutineItem` へ差し替える（テストファイル基準の相対 mock は使わない）。
8. 既存の helpers / notification 関連テストと、触ったページ・`index` スモークが緑。

## 5. テスト観点

- サイクル計測コマンドが 0（完了の一次証拠）。
- Notification の title / body が文言モジュール（sentinel mock）経由であることを固定。
- バレル再エクスポートのスモーク（既存 `index.test.ts`）が落ちない。
- DraggableRoutineList の編集モード mock が新 specifier で効く。
