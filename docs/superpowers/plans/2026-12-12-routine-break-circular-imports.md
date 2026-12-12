# Plan: routine 循環 import 解消

設計: `docs/superpowers/specs/2026-12-12-routine-break-circular-imports-design.md`

## Global Constraints

- 機能内部から specifier 完全一致の `@/features/routine`（バレル）を import しない。サブパス（`@/features/routine/components/...` 等）は可。
- 文言モジュールは `./locales/ja.json` 以外をトップレベル import しない。
- 公開シンボル名（`helpers` / `index` の export）を変えない。`ROUTINE_NOTIFICATION_MESSAGES` / `getRoutineNotificationBody` は helpers 再エクスポートのまま。`index.ts` には足さない。
- 完了判定は `find-import-cycles.mjs src/features/routine` が `cycles 0`。

## Step 1 — 失敗する計測を記録

リポジトリルート（`daily-routine` の最上位）で実行する。`src/` から実行すると対象が無く `cycles 0` の偽完了になる。

```bash
cd /Users/mash/Desktop/daily-routine
node ~/Desktop/dev-flow-kit/scripts/node/find-import-cycles.mjs src/features/routine
```

Expect: `cycles 3` と次の 3 行（順不同可）。

## Step 2 — 通知文言を葉モジュールへ

1. 追加 `src/features/routine/helpersNotificationMessages.ts`  
   - `ROUTINE_NOTIFICATION_MESSAGES` と `getRoutineNotificationBody` を `helpers.ts` から移す（`import texts from "./locales/ja.json"`）。
2. `helpersNotification.ts`: `./helpers` ではなく `./helpersNotificationMessages` から import。
3. `helpers.ts`: 同シンボルを `./helpersNotificationMessages` から再エクスポート（本体定義は置かない）。`helpersNotification` の再エクスポートは維持。

## Step 3 — ページの直パス import

1. `HomeContent.tsx`: `RoutineForm` を `../components/RoutineForm` から。
2. `DraggableRoutineList.tsx`: `SortableRoutineItem` を `../components/SortableRoutineItem` から。
3. `RoutineForm.stories.tsx`: バレル経由があれば直パスへ（`saveRoutines` 等）。

## Step 4 — テストと mock

1. `pages/__tests__/DraggableRoutineList.test.tsx` の `jest.mock("@/features/routine", ...)` を `jest.mock("@/features/routine/components/SortableRoutineItem", ...)` に差し替える。実装の相対文字列 `../components/SortableRoutineItem` をテストへ写さない（Jest は mock 相対をテストファイル基準で解決し、`pages/components/...` に外れる）。
2. `routineHelpers.browserNotification.test.ts`（または隣接スイート）で `jest.mock("../helpersNotificationMessages", ...)` し、`ROUTINE_NOTIFICATION_MESSAGES.title` と `getRoutineNotificationBody` を sentinel にする。`sendBrowserNotification(baseRoutine, dateKey)` 後に:
   ```ts
   expect(NotificationMock).toHaveBeenCalledWith(
     SENTINEL_TITLE,
     expect.objectContaining({
       body: SENTINEL_BODY,
       tag: baseRoutine.id,
     }),
   );
   ```
3. helpers 再エクスポート同一参照:
   ```ts
   expect(helpers.ROUTINE_NOTIFICATION_MESSAGES).toBe(
     messages.ROUTINE_NOTIFICATION_MESSAGES,
   );
   expect(helpers.getRoutineNotificationBody).toBe(
     messages.getRoutineNotificationBody,
   );
   ```
4. `RoutineForm.stories.tsx` の `saveRoutines` を `../storage`（stories は `components/` 直下なので `src/features/routine/storage.ts`）へ。`../../storage` にしない。

## Step 5 — 検証

リポジトリルートで:

```bash
cd /Users/mash/Desktop/daily-routine
node ~/Desktop/dev-flow-kit/scripts/node/find-import-cycles.mjs src/features/routine
# expect: cycles 0

rg -n "from [\"']@/features/routine[\"']" src/features/routine/pages src/features/routine/components --glob '!**/__tests__/**'
# expect: 0 件（stories 含む。完全一致。サブパスはマッチしない）

# 文言モジュールが ja.json 以外を import していないこと
rg -n "^import " src/features/routine/helpersNotificationMessages.ts
# expect: ./locales/ja.json のみ

# helpers.ts が ./helpersNotificationMessages から再エクスポートし、index.ts に当該2名が無いこと
rg -n "helpersNotificationMessages|ROUTINE_NOTIFICATION_MESSAGES|getRoutineNotificationBody" src/features/routine/helpers.ts src/features/routine/index.ts

npm test -- src/features/routine/__tests__/helpers src/features/routine/__tests__/routineHelpers.browserNotification.test.ts src/features/routine/__tests__/routineHelpers.notificationMessages.test.ts src/features/routine/__tests__/helpers.notificationMessages.identity.test.ts src/features/routine/__tests__/routineHelpers.notificationFilter.test.ts src/features/routine/__tests__/routineHelpers.sync.test.ts src/features/routine/__tests__/index.test.ts src/features/routine/pages/__tests__/DraggableRoutineList.test.tsx src/features/routine/pages/__tests__/RoutineList.test.tsx --no-coverage
```

Jest 30 では `--testPathPattern` を使わない（CLI が拒否する）。`npm test -- <ファイルパス>` で対象を渡す。

## Step 6 — ドキュメント

設計・本プランをコミット対象に含める（実装コミットと分ける）。
