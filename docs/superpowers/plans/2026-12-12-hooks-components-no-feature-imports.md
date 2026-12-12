# Plan: hooks・components から features への参照を外す

> 実装中はコミットしない。コミットは後の `/commit-ja` で責務ごとに分ける。

設計: `docs/superpowers/specs/2026-12-12-hooks-components-no-feature-imports-design.md`

## Goal

`src/hooks` と `src/components`（テスト・ストーリー含む）から `@/features` への import を 0 件にする。共有の `PageType` / `VALID_PAGES` は `src/types/pageType.ts` に移し、機能の操作は layouts / features / app から必須引数で渡す。

## Architecture

型だけを hooks が直接読む。同期・メニューデータ・認証同期・通知・認証ガードは、入口で実関数を注入し、途中の段はその参照をそのまま下へ渡す。0 件通知のスキップは `scheduleRoutineNotificationsIfPermitted` だけが持つ。

## Tech Stack

Next.js App Router、React、Jest、TypeScript。検証は `npm run lint`、`npm run typecheck`、`npm run typecheck:functions`、`npm test -- --runInBand`。

## Global Constraints

- `rg -n '@/features' src/hooks src/components` が 0 件。
- 注入する依存は TypeScript 上必須。省略呼び出しは型エラー。`npm run typecheck` だけでは省略可能な引数を検出できないので、一時ファイルで省略呼び出しを書いて `tsc` が落ちることを確認する。確認後に一時ファイルは消す。
- 依存を渡す各段は `toBe` で同一性を確かめる。
- 認証・同期・通知の契約、`PageType` の値、`AuthGuard` の表示分岐は変えない。
- `src/lib` から features への参照は今回触らない。
- features と layouts の `PageType` import は旧パスの再 export のまま残してよい。
- 実装中はコミットしない。

## File map

追加:

- `src/types/pageType.ts` — `PageType` と `VALID_PAGES` の定義
- `src/hooks/headerTodoList.ts` — `HeaderTodoList`
- `src/hooks/headerSyncDeps.ts` — `HeaderSyncDeps` と `HeaderSyncStatus`
- `src/hooks/headerMenuDataDeps.ts` — `HeaderMenuDataDeps`
- `src/hooks/authSyncDeps.ts` — `AuthSyncDeps` と通知予約用の `RoutineNotificationDeps`
- `src/app/AppClientProviders.tsx` — 通知の実関数を `ClientProviders` へ渡す client 境界
- `src/features/auth/AuthenticatedPage.tsx` — `useAuth` と `LoginPage` を `AuthGuard` へ渡す
- `src/layouts/__tests__/Header.wiring.test.tsx`
- `src/features/auth/__tests__/AuthProvider.wiring.test.tsx`
- `src/app/__tests__/AppClientProviders.test.tsx`
- `src/features/auth/__tests__/AuthenticatedPage.test.tsx`

変更: 設計書の hooks / components と、その呼び出し元（`Header.tsx`、`AuthProvider.tsx`、`layout.tsx`、`page.tsx`、`ClientProviders.tsx`）、該当テストと `AuthGuard.stories.tsx`、`architecture.md`。

## Interfaces

```ts
// src/types/pageType.ts
export type PageType = /* 現行 types.ts と同じ union */;
export const VALID_PAGES: PageType[] = /* 現行と同じ並び */;

// src/hooks/headerTodoList.ts
export type HeaderTodoList = {
  id: string;
  title: string;
  isHidden?: boolean;
};

// src/hooks/headerSyncDeps.ts
export type HeaderSyncStatus = {
  isSyncing: boolean;
  lastSyncTime: number | null;
  localLastModified?: number | null;
  remoteLastModified?: number | null;
  hasRemoteChanges: boolean;
  hasLocalChanges?: boolean;
  error: string | null;
};
export type HeaderSyncDeps = {
  getSyncStatus: () => HeaderSyncStatus;
  resetStaleSyncingState: () => void;
  scheduleRefreshSyncStatusFromStoredRemote: () => void;
  watchRemoteChanges: (callback: (hasChanges: boolean) => void) => () => void;
  uploadToFirestore: (options: { warnOnLargePayload: true }) => Promise<void>;
  downloadFromFirestore: (options: { reload: false }) => Promise<void>;
  isSyncUploadCancelledError: (error: unknown) => boolean;
};

// src/hooks/headerMenuDataDeps.ts
export type HeaderMenuDataDeps = {
  getSettings: () => {
    visibleFeatures?: { todoLists?: boolean };
    menuOrder?: string[];
  };
  getTodoLists: () => HeaderTodoList[];
  getSelectedTodoListId: () => string | null;
  setSelectedTodoListId: (id: string) => void;
};

// src/hooks/authSyncDeps.ts
import type { Routine } from "@/types/routine";
export type AuthSyncDeps = {
  isLocalAuthEnabled: boolean;
  checkIsAdmin: (uid: string) => Promise<boolean>;
  ensureAccountRecord: (
    uid: string,
    email: string | null,
    isAnonymous: boolean,
  ) => Promise<void>;
  getNotificationBootstrapRoutines: (uid: string) => Routine[] | null;
  syncRoutinesToFirebase: (
    routines: Routine[],
    functionsUrl: string,
    uid: string,
  ) => Promise<boolean>;
};
export type RoutineNotificationSchedule = {
  id: string;
  title: string;
  body: string;
  time: string;
  minutesAfter: number;
  dayOfWeek?: number;
  isHoliday?: boolean;
};
export type RoutineNotificationDeps = {
  hasNotificationPermission: () => boolean;
  getRoutines: () => Routine[];
  createNotificationSchedules: (
    routines: Routine[],
  ) => RoutineNotificationSchedule[];
  scheduleNotifications: (
    schedules: RoutineNotificationSchedule[],
  ) => Promise<boolean>;
};
```

呼び出しシグネチャ（依存は最後の必須引数、または既存オブジェクトに足す）:

- `getHeaderMenuItemData(isMenuOpen, deps: HeaderMenuDataDeps)`
- `useHeaderMenuItems(isMenuOpen, isAdmin, deps)`
- `useHeaderMenuActionBindings(isMenuOpen, isAdmin, signOut, closeMenu, deps)`
- `useHeaderMenuControllerActions(isMenuOpen, isAdmin, signOut, closeMenu, deps)`
- `useHeaderMenuController({ onNavigateAction, isAdmin, signOut, menuDataDeps })`
- `useHeaderSyncStatus(deps: HeaderSyncDeps)`
- `useHeaderSyncActions(isSyncing, deps)`
- `runHeaderUpload(isSyncing, deps)` / `runHeaderDownload(isSyncing, deps)` / `runHeaderSyncAction` は `isSyncUploadCancelledError` を deps から受け取る
- `initializeHeaderSyncState(deps)` / `getInitialHeaderSyncStatus(deps)` / `registerHeaderSyncListeners({ setSyncStatus, deps })`
- `useHeaderSync(deps)` / `useHeaderSyncController(deps)`
- `useAuthSync({ setUser, setIsAdmin, setLoading, setIsAdminLoading, deps })`
- `useAuthStateChangedHandler` と `useAuthSyncSubscription` も同じ `deps` を受け取る
- `scheduleRoutineNotificationsIfPermitted(deps: RoutineNotificationDeps)`
- `useRoutineNotificationScheduling(deps)` / `usePWAInstaller(deps)`
- `ClientProviders({ children, notificationDeps })`
- `AuthGuard({ children, user, loading, LoginPage })`。`user` は `{ uid: string } | null`
- `AuthenticatedPage({ children })`
- `AppClientProviders({ children })`

`headerSyncState.ts` の `HeaderSyncStatus` は `headerSyncDeps.ts` から再 export して、既存の型 import を壊さない。

旧 `src/features/routine/pages/types.ts` は次を再 export する。

```ts
export { VALID_PAGES, type PageType } from "@/types/pageType";
```

`RoutineData` と `RoutineCrudOps` の定義は旧ファイルに残す。

## Task 1: PageType と HeaderTodoList

**Files:** create `src/types/pageType.ts`, `src/hooks/headerTodoList.ts`, `src/types/__tests__/pageType.test.ts`. modify `src/features/routine/pages/types.ts`, all hooks listed below, `dynamicTodoMenuItems.ts`.

Hooks の `PageType` import を `@/types/pageType` にする:

- `headerMenuItemsBuilder.ts`（`VALID_PAGES` も）
- `headerMenuItemTypes.ts`
- `headerMenuInteractionActionsResult.ts`
- `headerMenuInteractionResult.ts`
- `headerMenuControllerResult.ts`
- `useHeaderMenuInteractionActions.ts`
- `useHeaderMenuController.ts`
- `useHeaderMenuInteraction.ts`
- `useHeaderMenuNavigationAction.ts`
- `headerMenuInteractionActions.ts`

`dynamicTodoMenuItems.ts` は `HeaderTodoList` を使う。`list.isHidden` と `list.title` と `list.id` の読み方は変えない。

テスト: `pageType.test.ts` で `VALID_PAGES` が現行の 24 値と同じ順であることを固定する。旧ファイルの再 export が同じ配列を指すことも `toBe` で確かめる。

Run: `npm test -- src/types/__tests__/pageType.test.ts --no-coverage`

## Task 2: ヘッダー同期の注入

**Files:** create `src/hooks/headerSyncDeps.ts`. modify `headerSyncState.ts`, `headerSyncActions.ts`, `useHeaderSyncStatus.ts`, `useHeaderSyncActions.ts`, `useHeaderSync.ts`, `useHeaderSyncController.ts`, `src/layouts/Header.tsx`, and tests `header-hooks.test-setup.ts`, `headerSyncState.test.ts`, `headerSyncActions.test.ts`, `useHeaderSyncStatus.test.tsx`, `useHeaderSyncActions.test.ts`, `useHeaderSync.test.ts`, `useHeaderSyncController.test.ts`, plus `src/layouts/__tests__/Header.wiring.test.tsx`.

`header-hooks.test-setup.ts` は `@/features/sync` を import しない。偽物の `HeaderSyncDeps` を export し、各テストがそのオブジェクトを渡す。

同一性:

- `useHeaderSyncController.test.ts`: `useHeaderSync` をモックし、渡した `deps` の各関数が `toBe`。
- `useHeaderSync.test.ts`: `useHeaderSyncStatus` と `useHeaderSyncActions` が同じ `deps` を受け取ったことを、各関数 `toBe`。
- `useHeaderSyncStatus.test.tsx`: `headerSyncState` の初期化・リスナー登録へ渡した deps の各関数が、テストが渡したものと `toBe`。さらに `deps.watchRemoteChanges` が購読に使われ、その第 1 引数が関数であること、戻り値の unsubscribe が unmount で呼ばれることを確かめる。`watchRemoteChanges` を呼ばない実装では落ちる。
- `headerSyncState.test.ts`: `getSyncStatus` / `resetStaleSyncingState` / `scheduleRefreshSyncStatusFromStoredRemote` が、テストが渡した関数と `toBe` で、その関数が呼ばれる。
- `useHeaderSyncActions.test.ts`: `runHeaderUpload` / `runHeaderDownload` へ渡した deps の各関数が `toBe`。
- `headerSyncActions.test.ts`: `uploadToFirestore` / `downloadFromFirestore` / `isSyncUploadCancelledError` がテストの偽物と `toBe`。
- `Header.wiring.test.tsx`: `useHeaderSyncController` と `useHeaderMenuController` をモックして Header を描画し、渡された同期関数が `@/features/sync` の実関数（テストではそのモック）と `toBe`。

`Header.tsx` は `@/features/sync` から実関数を import して `useHeaderSyncController(headerSyncDeps)` に渡す。既存の `Header.test-setup.tsx` が mock している関数はそのまま使える。

Run: `npm test -- src/hooks/__tests__/headerSyncActions.test.ts src/hooks/__tests__/headerSyncState.test.ts src/hooks/__tests__/useHeaderSyncStatus.test.tsx src/hooks/__tests__/useHeaderSyncActions.test.ts src/hooks/__tests__/useHeaderSync.test.ts src/hooks/__tests__/useHeaderSyncController.test.ts src/layouts/__tests__/Header.wiring.test.tsx --no-coverage`

## Task 3: ヘッダーメニューデータの注入

**Files:** create `src/hooks/headerMenuDataDeps.ts`. modify `headerMenuItemData.ts`, `useHeaderMenuItems.ts`, `useHeaderMenuActionBindings.ts`, `useHeaderMenuControllerActions.ts`, `useHeaderMenuController.ts`, `Header.tsx`, tests `headerMenuItemData.test.ts`, `useHeaderMenuItems.test.ts`, `useHeaderMenuActionBindings.test.ts`, `useHeaderMenuControllerActions.test.ts`, `useHeaderMenuController.test.ts`, `Header.wiring.test.tsx`.

`headerMenuItemData.test.ts` は features を mock しない。偽物の `HeaderMenuDataDeps` を渡す。メニューを閉じたときは `getSettings` を呼ばない、という既存の分岐を維持する。

同一性（各テストで渡した関数を `toBe`）:

- `Header` → `useHeaderMenuController` の `menuDataDeps`
- `useHeaderMenuController` → `useHeaderMenuControllerActions`
- `useHeaderMenuControllerActions` → `useHeaderMenuActionBindings`
- `useHeaderMenuActionBindings` → `useHeaderMenuItems`
- `useHeaderMenuItems` → `getHeaderMenuItemData`（第 2 引数の deps。`getHeaderMenuItemData` の引数は `(isMenuOpen, deps)` だけ）

`Header.tsx` は `getSettings`、`getTodoLists`、`getSelectedTodoListId`、`setSelectedTodoListId` を import して渡す。

Run: `npm test -- src/hooks/__tests__/headerMenuItemData.test.ts src/hooks/__tests__/useHeaderMenuItems.test.ts src/hooks/__tests__/useHeaderMenuActionBindings.test.ts src/hooks/__tests__/useHeaderMenuControllerActions.test.ts src/hooks/__tests__/useHeaderMenuController.test.ts src/layouts/__tests__/Header.wiring.test.tsx --no-coverage`

## Task 4: 認証同期の注入

**Files:** create `src/hooks/authSyncDeps.ts`, `src/features/auth/__tests__/AuthProvider.wiring.test.tsx`. modify `useAuthSync.ts`, `useAuthStateChangedHandler.ts`, `useAuthSyncSubscription.ts`, `AuthProvider.tsx`, tests `useAuthSync.test.tsx`, `useAuthStateChangedHandler.test.ts`, `useAuthSyncSubscription.test.tsx`.

`AuthProvider` は次を渡し、先頭で `import "@/features/sync/sync/dateKeyMigrationRegistration"` する。

- `isLocalAuthEnabled` from `@/features/auth/storage`
- `checkIsAdmin` / `ensureAccountRecord` from `@/features/account-admin/accountService`
- `getNotificationBootstrapRoutines` from `@/features/routine/storageRoutinesCore`
- `syncRoutinesToFirebase` from `@/features/routine/helpersSync`

`useAuthStateChangedHandler.ts` から features の import をすべて外す。読み取り順（bootstrap 読み取り → handler → `syncRoutinesToFirebase`）の既存テストは、注入した偽物で維持する。

`useAuthSyncSubscription` は `deps.isLocalAuthEnabled` を使う。テストは引数で true/false を渡し、`@/features/auth/storage` を mock しない。

同一性:

- `AuthProvider.wiring.test.tsx`: `useAuthSync` をモックし、渡された関数 4 つが実モジュールの export と `toBe`。`isLocalAuthEnabled` は実モジュールの値と一致する。加えて `AuthProvider` が `@/features/sync/sync/dateKeyMigrationRegistration` を読み込むことを、そのモジュールをモックして import された事実で固定する。
- `useAuthSync.test.tsx`: handler と subscription の両方に同じ `deps` の各関数が `toBe` で届き、`isLocalAuthEnabled` も同じ真偽値が届く。

Run: `npm test -- src/hooks/__tests__/useAuthSync.test.tsx src/hooks/__tests__/useAuthStateChangedHandler.test.ts src/hooks/__tests__/useAuthSyncSubscription.test.tsx src/features/auth/__tests__/AuthProvider.wiring.test.tsx --no-coverage`

## Task 5: 通知予約の注入

**Files:** create `src/app/AppClientProviders.tsx`, `src/app/__tests__/AppClientProviders.test.tsx`. modify `routineNotificationScheduling.ts`, `useRoutineNotificationScheduling.ts`, `usePWAInstaller.ts`, `ClientProviders.tsx`, `src/app/layout.tsx`, tests `routineNotificationScheduling.test.ts`, `useRoutineNotificationScheduling.test.tsx`, `usePWAInstaller.test.tsx`, `ClientProviders.test.tsx`.

`layout.tsx` は `AppClientProviders` を描画する。`AppClientProviders` は client component で、`@/features/notification` の `hasNotificationPermission`、`createNotificationSchedules`、`scheduleNotifications` と、`@/lib/storage` の `getRoutines` を `ClientProviders` に渡す。0 件スキップは実装しない。

`routineNotificationScheduling.test.ts` は `@/features/notification` を import しない。偽物を引数で渡し、許可なし・予定あり・予定 0 件の既存 3 ケースを維持する。

同一性:

- `AppClientProviders.test.tsx`: `ClientProviders` をモックする。`@/features/notification` と `@/lib/storage` をモックし、`ClientProviders` に渡った 4 関数が、そのモックした export と `toBe`。別モジュールの同名関数では通らない。
- `ClientProviders.test.tsx`: `usePWAInstaller` が同じ 4 関数を受け取ったことを `toBe`。既存の保存失敗バナーのケースは `notificationDeps` を明示して残す。
- `usePWAInstaller.test.tsx`: `useRoutineNotificationScheduling` に渡した deps の 4 関数が、テストの偽物と `toBe`。
- `useRoutineNotificationScheduling.test.tsx`: 返した関数を呼ぶと、`scheduleRoutineNotificationsIfPermitted` に渡った 4 関数がテストの偽物と `toBe`。

Run: `npm test -- src/hooks/__tests__/routineNotificationScheduling.test.ts src/hooks/__tests__/useRoutineNotificationScheduling.test.tsx src/hooks/__tests__/usePWAInstaller.test.tsx src/components/__tests__/ClientProviders.test.tsx src/app/__tests__/AppClientProviders.test.tsx --no-coverage`

## Task 6: AuthGuard の注入

**Files:** create `src/features/auth/AuthenticatedPage.tsx`, `src/features/auth/__tests__/AuthenticatedPage.test.tsx`. modify `AuthGuard.tsx`, `AuthGuard.test.tsx`, `AuthGuard.stories.tsx`, `src/app/page.tsx`.

`page.tsx` は `AuthenticatedPage` で `HomePage` を包む。`AuthGuard` は props の `loading` / `user` / `LoginPage` だけで分岐する。

`AuthGuard.test.tsx` は `@/features/auth` を import しない。`LoginPage` はテスト内のスタブ。既存 4 ケース（ローディング、未認証、認証済み、UID 切り替え）を残す。ローディング中と未認証では children が出ない（L-463）。

`AuthenticatedPage.test.tsx`: `useAuth` と `AuthGuard` をモックする。`AuthGuard` に渡した `user` と `loading` はモックした `useAuth` の戻りと一致し、`LoginPage` は `@/features/auth` の実 `LoginPage` と `toBe`。

Stories は `AuthContext` を使わず、`user` / `loading` / スタブの `LoginPage` を args で渡す。

Run: `npm test -- src/components/__tests__/AuthGuard.test.tsx src/features/auth/__tests__/AuthenticatedPage.test.tsx --no-coverage`

## Task 7: ドキュメントと全体検証

`docs/02-development/architecture.md` の注意書きを、hooks と AuthGuard の例外を外した文にする。`src/lib` の記述は残す。

省略の型エラー確認（リポジトリ内の一時ファイル。確認後に削除）:

```bash
# 既存の必須引数は揃えたまま、新しい依存だけを省いた一時 .ts を書く。
# useHeaderSyncController() は元から引数なしなので、deps を渡さない呼び出しでよい。
# useHeaderMenuController は onNavigateAction / isAdmin / signOut を渡し menuDataDeps だけ省く。
# useAuthSync は setUser など 4 つの setter を渡し deps だけ省く。
# usePWAInstaller() は deps を渡さない。
# ClientProviders は children だけ渡し notificationDeps を省く。
# AuthGuard は children だけ渡し user / loading / LoginPage を省く。
# それぞれ npx tsc --noEmit -p tsconfig.json が非ゼロになることを確認してから削除する。
# 既存の必須引数不足で落ちただけでは、新しい依存の必須化を確認したことにしない。
```

```bash
rg -n '@/features' src/hooks src/components
# ヒット 0
rg -n "export type PageType" src
# src/types/pageType.ts だけ（再 export は export type PageType ではない）
npm run lint
npm run typecheck
npm run typecheck:functions
npm test -- --runInBand --no-coverage
```

## 知見

- L-060: Task 2〜6 の同一性テスト。依存は必須。
- L-463: Task 6 の AuthGuard テスト。
