# 未使用・テストだけが使う export の整理 Implementation Plan

> 実装中はコミットしない。コミットは後の `/commit-ja` で責務ごとに分ける。

設計: `docs/superpowers/specs/2026-12-12-unused-testonly-exports-design.md`

## Goal

`src` の named export について、UNUSED を `HOME_ENTRY_NAMES` だけにし、TESTONLY を設計書の「残してよい」名前だけにする。実行時の挙動は変えない。

## Architecture

型と、同じファイルの本番が使う関数・定数は export を外す。テストは本番の公開入口を呼ぶ。本番が一度も呼ばない関数・定数は削除する。`next.config.ts` と Next.js の規約、fixtures、テスト用リセット、画面が使っていない部品の export は残す。

## Tech Stack

TypeScript、Jest、既存の `find-unused-exports.mjs`。検証は `npm run lint`、`npm run typecheck`、`npm run typecheck:functions`、`npm test -- --runInBand`。

## Global Constraints

- 計測と完了判定: `node /Users/mash/Desktop/dev-flow-kit/scripts/node/find-unused-exports.mjs --base 28c979b0e59b3ffb307e2d7dcd895dab8dcf90f3 --src src`
- 実装直前に同じコマンドを再実行し、出た名前を正とする。下の一覧は設計時点の `main`（`849c6f48`）の結果。再実行で増えた名前は設計の手順で分類する。消えた名前は触らない。
- 残してよい名前以外をスクリプトに残さない。UNUSED で残してよいのは `HOME_ENTRY_NAMES` だけ。
- `next.config.ts` の `SECURITY_HEADERS`、`HOME_ENTRY_NAMES`、`collectEntryInitialFiles`、`isHomeShellAsset` の import は変えない。
- 保存・認証・同期の契約、画面の配線は変えない。本番が使っていない部品は削除しない。
- export を外した名前を、テストと Story は import しない。
- 実装中はコミットしない。

## File map

変更する定義ファイルは、下の各タスクの一覧。テストと Story は、その名前を import しているファイル。`src/features/todo-lists/todoListDetailPersistActions.ts` は削除し、`todoListDetailStateActions.ts` の `export *` から外す。`todoListDetailPersistActions.test.ts` は削除する。

## Interfaces

公開のまま残す入口（テストが寄せる先。シグネチャは現状のまま）:

- `parseStorageValue`、`toStorageWriteFailureReason`
- `useCurrentMinute`、`notifyCurrentMinute`
- `registerAppServiceWorkers`、`getFcmServiceWorkerRegistration`
- `SECURITY_HEADERS`（`CONTENT_SECURITY_POLICY` は export しない。テストは `SECURITY_HEADERS` の `Content-Security-Policy` の値を見る）
- `collectEntryInitialFiles`、`isHomeShellAsset`、`HOME_ENTRY_NAMES`
- `generateApiKey`
- `submitCreateAccount`
- `isLocalAuthEnabled`、`readLocalAuthSnapshot`、`writeLocalAuthSnapshot`、`buildLocalAuthUser`
- `createBudgetPageStateResult`、`syncBudgetMonthData`
- `collectRegisteredSyncData`、`hasRegisteredLocalSyncData`、`saveRegisteredSyncData`、`collectTransferPayload`
- `scheduleRefreshSyncStatusFromStoredRemote`
- `createWorkTrackerResetFormAction`、`createWorkTrackerStartTimerAction`
- `useTodoListDetailDataState`（詳細の保存はここが `saveTodoListsToLocal` を渡す）
- `Header`（`HeaderProps` は export しない。テストは `ComponentProps<typeof Header>`）

---

### Task 1: 計測を取り直す

**Files:**
- 変更なし。出力を控える。

- [ ] **Step 1: スクリプトを実行する**

```bash
node /Users/mash/Desktop/dev-flow-kit/scripts/node/find-unused-exports.mjs --base 28c979b0e59b3ffb307e2d7dcd895dab8dcf90f3 --src src
```

Expected: UNUSED と TESTONLY の行が出る。この出力を以降の作業一覧にする。

- [ ] **Step 2: 残してよい名前を控える**

残してよい名前: `HOME_ENTRY_NAMES`、`SECURITY_HEADERS`、`collectEntryInitialFiles`、`isHomeShellAsset`、`viewport`、`sampleMonthlyHistory`、`sampleCalendarPomodoroHistory`、`samplePomodoroHistory`、`createBaseViewModel`、`sampleTrainDelay`、`sampleCompletedRoutines`、`sampleTodoLists`、`sampleWorkSessions`、`sampleSessionHistory`、`STATICS_BEFORE_LISTS`、`STATICS_AFTER_LISTS`、`resetUserDocWatchForTests`、`resetWatchRemoteForTests`、`CloudSyncSection`、`SectionCard`。

---

### Task 2: UNUSED の export を外す

**Files:**
- Modify: 下の型と値の定義ファイル。同じファイル内の参照はそのまま。

型は `export type` / `export interface` の `export` だけ外す。同じファイルの注釈はその型を使う。

- `src/features/budget/budgetAllowanceTransfer.ts`: `BudgetAllowanceExportFile`、`BudgetAllowanceImportFailure`、`BudgetAllowanceImportResult`
- `src/features/budget/budgetCategoryCrudPersistActions.ts`: `PersistBudgetCategories`
- `src/features/budget/budgetExpenseItemCrudPersistActions.ts`: `PersistBudgetExpenseItems`
- `src/features/budget/budgetExpenseItemKindGroups.ts`: `BudgetExpenseItemKindGroups`
- `src/features/budget/budgetIncomeItemCrudPersistActions.ts`: `PersistBudgetIncomeItems`
- `src/features/budget/budgetPageStateResult.ts`: `BudgetPageViewState`、`BudgetPageActions`
- `src/features/budget/storageAllowanceItems.ts`: `BudgetAllowanceSaveResult`
- `src/features/budget/utils/expenseTotals.ts`: `ExpenseTotals`
- `src/features/budget/utils/metrics.ts`: `BudgetMetrics`
- `src/features/bug-report/hooks/useBugReportSubmitStatus.ts`: `BugReportSubmitStatusState`
- `src/features/bug-report/imageSelection.ts`: `SelectBugReportImagesResult`
- `src/features/journal/weekly/useWeeklyLogWeekNavigation.ts`: `WeeklyLogWeekNavigation`
- `src/features/pomodoro/pomodoroCompletionTransition.ts`: `TimerCompletionResult`
- `src/features/preset/presetApplyWorkflow.ts`: `PresetApplyFailureReason`、`PresetApplyResult`
- `src/features/preset/presetCreateWorkflow.ts`: `PresetCreateFailureReason`
- `src/features/preset/presetDuplicateWorkflow.ts`: `PresetDuplicateFailureReason`
- `src/features/preset/presetEditSaveWorkflow.ts`: `PresetEditFailureReason`
- `src/features/preset/storageMutations.ts`: `UpdatePresetResult`
- `src/features/routine/hooks/routineCrudPlan.ts`: `RoutineSubmitPlan`
- `src/features/routine/pages/homeTypes.ts`: `HomeDisplayState`、`HomeCrudState`、`HomeRoutineOps`、`HomePageNavigationState`
- `src/features/routine/routineReorderScheduleModel.ts`: `RoutineReorderRange`
- `src/features/settings/helpers/appearance.ts`: `ThemeOption`、`SwipeActionOption`
- `src/features/statistics/statistics/categoryAggregation.ts`: `CategoryStatsAccumulator`
- `src/features/statistics/statistics/dailyAggregation.ts`: `DailyStatsTotals`
- `src/features/statistics/statistics/weeklyGoalDefinitions.ts`: `GoalDefinition`
- `src/features/statistics/statistics/weeklyGoals.ts`: `CalculateWeeklyGoalProgressParams`
- `src/features/sync/sync/budgetSyncData.ts`: `BudgetSyncData`、`BudgetSyncDataSummary`
- `src/features/sync/sync/todoListSyncData.ts`: `TodoListSyncData`、`TodoListSyncDataSummary`
- `src/features/sync/sync/userDocWatch.ts`: `UserDocListener`
- `src/features/test-matrix/matrixComputations.ts`: `StoredDetailCase`、`ResolvedItemStatus`
- `src/features/todo-lists/TodoCategorySwatches.tsx`: `TodoCategorySwatchesProps`
- `src/features/todo-lists/TodoItemColorSwatches.tsx`: `TodoItemColorSwatchesProps`
- `src/features/todo-lists/TodoItemDragHandle.tsx`: `TodoItemDragHandleTone`
- `src/features/todo-lists/TodoListBulkColorPicker.tsx`: `TodoListBulkColorPickerProps`
- `src/features/todo-lists/TodoListClipboardBar.tsx`: `TodoListClipboardBarProps`
- `src/features/todo-lists/TodoListCompletedVisibilityControls.tsx`: `TodoListCompletedVisibilityControlsProps`
- `src/features/todo-lists/TodoListDetail.tsx`: `TodoListDetailProps`
- `src/features/todo-lists/TodoListSelectionBar.tsx`: `TodoListSelectionBarProps`
- `src/features/todo-lists/TodoListUndoRedoControls.tsx`: `TodoListUndoRedoControlsProps`
- `src/features/todo-lists/todoListDetailToolbarState.ts`: `ToolbarState`
- `src/features/todo-lists/todoListHistoryReducer.ts`: `HistoryAction`
- `src/features/todo-lists/useTodoListInteractionMode.ts`: `UseTodoListInteractionModeParams`
- `src/features/weather/api/locationNameCache.ts`: `LocationNameCacheEntry`
- `src/features/weather/page/pageStateActions.ts`: `WeatherCoordinates`
- `src/features/workout-tracker/page/workoutTrackerMutationActions.ts`: `ConfirmDeleteWorkoutRecord`
- `src/hooks/routineNotificationDeps.ts`: `RoutineNotificationSchedule`
- `src/hooks/useAuthSync.ts`: `UseAuthSyncArgs`
- `src/hooks/useHeaderMenuController.ts`: `UseHeaderMenuControllerParams`、`UseHeaderMenuControllerResult`
- `src/hooks/useHeaderMenuItems.ts`: `UseHeaderMenuItemsResult`
- `src/hooks/useHeaderSync.ts`: `UseHeaderSyncResult`
- `src/hooks/useHeaderSyncActions.ts`: `UseHeaderSyncActionsResult`
- `src/hooks/useHeaderSyncController.ts`: `UseHeaderSyncControllerResult`
- `src/lib/swPrecacheFilter.ts`: `ChunkLike`

同じファイルの本番が使う値は `export` だけ外す。他ファイルは今も import していない。

- `src/features/budget/utils/date.ts`: `isSameMonthKey`
- `src/features/meal/helpers.ts`: `MEAL_TODAY_NOTES_PREFIX`、`MEAL_RECENT_MEMO_PREFIX`
- `src/features/routine/components/routineCardPresentation.ts`: `ROUTINE_CARD_CONTENT_TEXT`
- `src/features/routine/components/routineFormTimePresentation.ts`: `ROUTINE_DAY_NAMES`、`getRoutineDayNameLabel`
- `src/features/sync/sync/scheduleRefreshSyncStatus.ts`: `SYNC_STATUS_REFRESH_MAX_WAIT_MS`
- `src/features/todo-lists/mapTodoListDetailViewSections.ts`: `mapTodoListDetailChromeProps`、`mapTodoListDetailSortableItemsProps`、`mapTodoListDetailAddFormProps`、`mapTodoListDetailBodyProps`
- `src/features/weather/api/locationNameCache.ts`: `WEATHER_LOCATION_NAME_CACHE_KEY`、`locationNameCacheKey`、`isFreshLocationNameEntry`
- `src/hooks/headerSyncMessages.ts`: `HEADER_SYNC_MESSAGES`
- `src/hooks/headerSyncState.ts`: `INITIAL_HEADER_SYNC_STATUS`

`HOME_ENTRY_NAMES` は export したままにする。

- [ ] **Step 1: 上記の export を外す**
- [ ] **Step 2: 型チェックする**

```bash
npm run typecheck
```

Expected: 成功。失敗したら、外した名前を import しているファイルを直し、再度実行する。

---

### Task 3: TESTONLY の型の export を外す

**Files:**
- Modify: 定義ファイルと、その型を import しているテスト。

型の export を外す。テストは、同じテストファイルに同じ形の型を書くか、公開関数の `Parameters` / `ReturnType` / `ComponentProps` を使う。定義ファイルの外から型名を import しない。

- `src/features/auth/storage.ts`: `LocalAuthSnapshot`。`storage.test.ts` は `readLocalAuthSnapshot` の戻りと `writeLocalAuthSnapshot` の引数で形を書く。
- `src/features/routine/hooks/routineMutationCoordinator.ts`: `RoutineMutation`。`useRoutineCrudMutationActions.test.ts` はテスト内の型にする。
- `src/features/sync/sync/workoutSyncData.ts`: `WorkoutSyncData`。`workoutSyncData.test.ts` は collect の戻りで確かめる。
- `src/features/todo-lists/TodoCategorySortableList.tsx`: `TodoCategorySortableListProps`
- `src/features/todo-lists/TodoListManagementSortableList.tsx`: `TodoListManagementSortableListProps`
- `src/features/todo-lists/mapTodoListDetailViewSections.ts`: `TodoListDetailComposition`。テストは `mapTodoListDetailViewSections` の第 1 引数の形をテスト内に書く。
- `src/features/todo-lists/todoListActionStatusBarMode.ts`: `ActionBarMode`
- `src/features/todo-lists/todoListHistoryReducer.ts`: `HistoryState`。テストは `createInitialHistoryState` の戻りで扱う。
- `src/features/weather/preload/shouldSkipWeatherPreload.ts`: `RawWeatherCache`
- `src/layouts/Header.tsx`: `HeaderProps`。`Header.test-setup.tsx` は次にする。

```ts
import type { ComponentProps } from "react";
import { Header } from "../Header";

const defaultProps: ComponentProps<typeof Header> = {
  // 既存の defaultProps と同じ値
};
export const renderHeader = (props?: Partial<ComponentProps<typeof Header>>) => {
```

- `src/lib/swPrecacheFilter.ts`: `ChunkGroupLike`。テストは次の形をテストファイル内に書く。

```ts
type ChunkGroupLike = {
  chunks: { files: string[]; auxiliaryFiles: string[] }[];
};
```

- [ ] **Step 1: 上記の型の export を外し、テストの import を直す**
- [ ] **Step 2: 型チェックする**

```bash
npm run typecheck
```

Expected: 成功。

---

### Task 4: TESTONLY の関数と定数を外し、テストを入口へ移す

**Files:**
- Modify: 下の定義ファイルと、名前を import しているテスト。`src/__tests__/reactCompilerToday.contract.test.ts` のコメントに `getCurrentMinute` があっても、export を外したあとのスクリプト対象にはならない。コメントは残してよい。

共通のやり方:

1. 定義ファイルで、その名前を呼んでいる export 関数を探す。本番の他ファイルがその export を import していれば、それが入口。
2. 定義の `export` を外す。
3. テストは入口を import し、以前の assertion と同じ結果を入口の戻り・呼び出し・保存モックで固定する。
4. 定数の値をテストが直接見ていた場合、入口の結果がその値を含むなら入口の結果で固定する。含まないなら期待リテラルを書く。

入口が上の Interfaces と違う場合は、定義ファイルの export 関数のうち、本番の他ファイルが import しているものを使う。

個別に入口が決まっているもの:

- `matchesDefaultShape` → `parseStorageValue`。既存の `describe("matchesDefaultShape")` を消し、同じ入力を JSON 文字列にして `parseStorageValue` へ渡す。形が一致すればパース結果、不一致なら defaultValue。null とプリミティブの default は、保存文字列のパース結果をそのまま返す。`storageValueGuard.test.ts` に既にある `parseStorageValue` のケースと重複する assertion は 1 つにする。
- `getCurrentMinute` → `useCurrentMinute` と `notifyCurrentMinute`。`useCurrentMinute.test.ts` の import から `getCurrentMinute` を外す。分の開始時刻、同じ分で値が変わらないこと、通知が無いと表示が変わらないことは、フックの `result.current` で見る。
- `registerServiceWorkers`、`APP_SHELL_SW_PATH`、`FCM_SW_PATH`、`FCM_SW_SCOPE` → `registerAppServiceWorkers`。パスとスコープはリテラル `"/sw.js"`、`"/firebase-messaging-sw.js"`、`"/firebase-cloud-messaging-push-scope"`、`"/"` で見る。`enableAppShell: true` の登録は `NODE_ENV=production` の `registerAppServiceWorkers`、`false` は production 以外。`registerServiceWorkers` を直接呼ぶ describe は、`registerAppServiceWorkers` の既存テストと重複するケースを消し、残る性質（非対応環境で落ちない、スコープの分け方）を `registerAppServiceWorkers` 経由で残す。2 回呼んで毎回 options を使う、という内部関数だけの性質は、公開入口が Promise を使い回すので、既存の「一度だけ登録する」テストに任せて消す。
- `CONTENT_SECURITY_POLICY` → `SECURITY_HEADERS`。テストは `SECURITY_HEADERS.find((header) => header.key === "Content-Security-Policy")?.value` を `EXPECTED_CSP` と比べ、`parseCsp` にもその値を渡す。
- `isQuotaExceededError` → `toStorageWriteFailureReason`。QuotaExceededError と `NS_ERROR_DOM_QUOTA_REACHED` は `"quota-exceeded"`、それ以外は `"unknown"`。
- `API_KEY_PREFIX` → `generateApiKey`。テストは `key.startsWith("drk_")` を見る。
- `canCreateAccount` → `submitCreateAccount`。空のメールまたはパスワードでは作成処理を呼ばないこと、両方あれば呼ぶことを、既存の submit テストで固定する。`canCreateAccount` を直接呼ぶケースは消す。
- `isLocalDevHostname` → `isLocalAuthEnabled`。hostname を差し替えてモジュールを読み直し、`isLocalAuthEnabled` を見る。
- `createBudgetPageViewState`、`createBudgetPageActions` → `createBudgetPageStateResult`。テストは戻り値の `view` と `actions` を見る。
- `applyMonthSnapshot` → `syncBudgetMonthData`。スナップショットの expenses と defaultExpenseDate が setter に渡ることを、`syncBudgetMonthData` 経由で見る。
- `hasWorkNameInput` → `saveWorkTrackerSession`。空白の作業名では保存しない、という既存ケースで固定し、直接呼ぶケースは消す。
- `SYNC_FEATURES` → `collectRegisteredSyncData` と `saveRegisteredSyncData`。`syncDataNormalizer.test.ts` は `SYNC_FEATURES` を import しない。欠損フィールドは `saveRegisteredSyncData({})` のあと、各 storage の保存モックがローカル値を受け取ったことで見る。リモート値があるキーはその値、無いキーはローカル値、という区別も保存モックの引数で見る。`collectRegisteredSyncData` のキー集合が `SYNC_PAYLOAD_KEYS` と一致することも見る。
- `MAX_HISTORY` → `todoListHistoryReducer`。`past` が 50 件のときにさらに persist すると、`past` の長さは 50 のまま、最古のエントリが落ちる。テストは数値リテラル `50` を使う。`MAX_HISTORY` は import しない。
- 同期データの `collect*` / `normalize*` / `save*` / `has*` → それぞれ `collectRegisteredSyncData`、`saveRegisteredSyncData`、`hasRegisteredLocalSyncData`。機能単体のテストが内部関数の戻りを見ている場合は、登録済みの collect / save / has を通した storage モックで同じ性質を見る。
- `measureSyncUploadBytes`、`shouldWarnLargeSyncUpload`、`SyncUploadCancelledError` → アップロードの公開関数（`uploadToFirestore` など、定義ファイルの外の本番が import している関数）。警告とキャンセルの既存のアップロードテストで固定できる性質はそこへ移し、内部を直接呼ぶテストは消す。公開テストが同じ入力を既に持っていれば、内部テストだけ消す。
- ラベル定数 `PRESET_CREATE_OPEN_LABEL`、`PRESET_CREATE_CANCEL_LABEL` → そのラベルを描く公開の表示関数またはコンポーネント。テストは画面の文言リテラルを見る。
- `TOKYO_COORDINATES` → 初期座標を返す公開関数。テストは緯度経度のリテラルを見る。
- `runHeaderSyncAction` → ヘッダー同期の公開アクション。テストはそのアクションを呼ぶ。

残りの TESTONLY（上に無い名前）も同じ共通のやり方で処理する。対象:

- `resolveExpenseUsedTime`
- `createEmptyAchievementCalendarSelection`
- `applyCanceledPresetEdit`
- `saveRoutineCrudScrollPosition`
- `groupRoutinesByGroupId`
- `resolveHistoryDayValue`、`selectRoutinesForHistory`、`createRoutineSnapshots`
- `hasSelectedOption`
- `getMissingTokenResult`、`getNotificationSuccessResult`、`getNotificationRuntimeErrorResult`
- `parseSettingNumber`、`parseSettingsNumbers`
- `createCategoryStatsAccumulator`、`accumulateCategoryHistory`
- `accumulateMonthlyTotals`、`findMonthlyAchievementExtremes`
- `SYNC_STATUS_REFRESH_WAIT_MS`（テストの待ち時間はリテラル `300`。上限はリテラル `1000`）
- `normalizeItemIndents`
- `isTodayForecastDate`、`getDefaultSelectedForecastDate`、`getUpcomingHourlyForecasts`、`getHourlyForecastsForSelectedDate`
- `resolveInitialWeatherCoordinates`、`getInitialLocationStatus`

- [ ] **Step 1: 上の export を外し、テストを入口へ移す**
- [ ] **Step 2: 触ったテストを実行する**

```bash
npm test -- --runInBand src/lib/storage/__tests__/storageValueGuard.test.ts src/hooks/__tests__/useCurrentMinute.test.ts src/hooks/__tests__/serviceWorkerRegistration.test.ts src/lib/__tests__/securityHeaders.test.ts src/features/sync/__tests__/syncDataNormalizer.test.ts src/features/sync/__tests__/featureRegistry.test.ts
```

Expected: 成功。

---

### Task 5: 本番が呼ばない関数と定数を削除する

**Files:**
- Modify: 下の定義とテスト。
- Delete: `src/features/todo-lists/todoListDetailPersistActions.ts`、`src/features/todo-lists/__tests__/todoListDetailPersistActions.test.ts`

削除の前に、定義ファイル以外の本番 `src` がその名前を import していないことを確認する。import していれば削除せず、Task 4 のやり方で export だけ外す。

- `API_KEY_EXPIRES_AT_MAX_MS`: 定数を削除。`rulesConsistency.test.ts` は `API_KEY_TTL_MS < 91 * 24 * 60 * 60 * 1000` と、rules の日数が 91 であることを見る。定数の import を外す。
- `toDateKey`: 関数を削除。`budgetHelpers-and-utils.test.ts` の `toDateKey` の assertion を消す。`jstTodayBoundary.test.ts` は import を外し、ローカル暦日を次で作る。

```ts
const localDateKey = (date: Date): string => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};
```

既存の `expect(toDateKey(new Date())).toBe("2026-03-07")` は `expect(localDateKey(new Date())).toBe("2026-03-07")` にする。もう一方の `"2026-03-31"` も同じ。

- `shiftMonth`: 関数と `calendarDate.test.ts` の `describe("shiftMonth")` を削除する。カレンダーの月移動は `toMonthDate` を使う。
- `FIRESTORE_DOC_MAX_BYTES`: 定数を削除。`uploadSize.test.ts` のその assertion を消し、`SYNC_UPLOAD_WARN_BYTES` が `786432` であることの assertion は残す。
- `registeredPayloadKeys`、`registeredStorageKeys`: 関数を削除。`featureRegistry.test.ts` の payload キーは `Object.keys(collectRegisteredSyncData())` と `SYNC_PAYLOAD_KEYS` の完全一致で見る（storage モックを先に置く）。storage キーのテストは、`USER_DATA_KEYS` から同期の保存が書くキーを除くと `selected-todo-list-id` だけ、という期待を、保存モックが扱うキーのリテラル一覧で見る。一覧は削除前の `registeredStorageKeys()` の戻りと同じキーにする。
- `hasAnyLocalSyncData`: 関数を削除。`localDataHelpers.test.ts` は `hasRegisteredLocalSyncData` を import し、同じ入力と同じ期待で呼ぶ。
- `cancelScheduledRefreshSyncStatusFromStoredRemote`: 関数を削除。`scheduleRefreshSyncStatus.test.ts` は各テストで `jest.isolateModules` して `scheduleRefreshSyncStatusFromStoredRemote` を読み直し、モジュール内のタイマーを持ち越さない。`afterEach` で `jest.clearAllTimers()` と `jest.useRealTimers()` をする。
- `createPersistTodoListsAction`: ファイルを削除し、`todoListDetailStateActions.ts` から `export * from "./todoListDetailPersistActions"` を消す。`todoListDetailStateActions.test.ts` の persist action のケースを消す。詳細画面の保存は `useTodoListDetailDataState.test.tsx` が `saveTodoListsToLocal` を `useTodoListHistory` へ渡すことを既に見ている。
- `resetWorkTrackerForm`、`startWorkTrackerTimer`: 関数を削除。`page.stateActions.test.ts` の該当ケースを消す。フォーム初期化は `createWorkTrackerResetFormAction` のテスト、タイマー開始は `createWorkTrackerStartTimerAction` のテストが既にある。

- [ ] **Step 1: 上記を削除し、テストを直す**
- [ ] **Step 2: 触ったテストを実行する**

```bash
npm test -- --runInBand src/features/api-key/__tests__/rulesConsistency.test.ts src/features/budget/__tests__/jstTodayBoundary.test.ts src/features/calendar/__tests__/calendarDate.test.ts src/features/sync/__tests__/featureRegistry.test.ts src/features/sync/__tests__/localDataHelpers.test.ts src/features/sync/__tests__/scheduleRefreshSyncStatus.test.ts src/features/todo-lists/__tests__/todoListDetailStateActions.test.ts src/features/todo-lists/__tests__/useTodoListDetailDataState.test.tsx src/features/work-tracker/__tests__/page.stateActions.test.ts src/features/work-tracker/__tests__/workTrackerFormActions.test.ts src/features/work-tracker/__tests__/workTrackerTimerActions.test.ts
```

Expected: 成功。

---

### Task 6: 完了判定と全体の検証

- [ ] **Step 1: スクリプトを再実行する**

```bash
node /Users/mash/Desktop/dev-flow-kit/scripts/node/find-unused-exports.mjs --base 28c979b0e59b3ffb307e2d7dcd895dab8dcf90f3 --src src
```

Expected: 出力の名前が Task 1 の「残してよい名前」だけ。UNUSED は `HOME_ENTRY_NAMES` だけ。違う名前が残っていたら、その名前を設計の手順で処理してから再実行する。

- [ ] **Step 2: 全体の検証**

```bash
npm run lint && npm run typecheck && npm run typecheck:functions && npm test -- --runInBand
```

Expected: すべて成功。

- [ ] **Step 3: next.config の import が残っていることを確かめる**

```bash
rg -n "SECURITY_HEADERS|HOME_ENTRY_NAMES|collectEntryInitialFiles|isHomeShellAsset" next.config.ts
```

Expected: 4 つの名前が import と利用の両方に出る。
