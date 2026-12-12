# 設計: hooks・components から features への参照を外す

カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/74?project=8

## 目的

コーディング規約では `src/hooks/` と `src/components/` は `src/features/` を参照しない。現状はヘッダー、認証同期、通知、`AuthGuard` が `@/features/*` を import している。共有の型は `src/types/` へ移し、機能側の操作は features / layouts / app から引数で渡す。

## 現状

`rg '@/features' src/hooks src/components` の対象（実装・テスト・ストーリー）:

- PageType / VALID_PAGES: `src/features/routine/pages/types.ts` をヘッダー系フックが import
- TodoList 型: `src/hooks/dynamicTodoMenuItems.ts`
- 設定・Todo ストレージ: `src/hooks/headerMenuItemData.ts`
- 同期 API と `SyncStatus`: `headerSyncActions.ts`、`headerSyncState.ts`、`useHeaderSyncStatus.ts`
- ローカル認証フラグ: `useAuthSyncSubscription.ts`
- アカウント・ルーティン同期・日付キー移行の登録: `useAuthStateChangedHandler.ts`
- 通知 API: `routineNotificationScheduling.ts`
- `useAuth` / `LoginPage`: `AuthGuard.tsx`、`AuthGuard.test.tsx`、`AuthGuard.stories.tsx`
- 上記を mock している `src/hooks/__tests__` と `src/components/__tests__`

`src/app/layout.tsx` と `src/app/page.tsx` は Server Component。関数 props は Server から Client へ渡せない。

カード本文が挙げるのは 4 ファイルだが、完了条件は hooks・components 全体の 0 件。

## 決めたこと

推奨案を採用する。ユーザー確認はしない（feature-queue の方針）。

### 共有の型

- `PageType` と `VALID_PAGES` を `src/types/pageType.ts` に移す。`RoutineData` と `RoutineCrudOps` は `src/features/routine/pages/types.ts` に残す。
- 旧ファイルは `PageType` と `VALID_PAGES` を再 export する。features と layouts の既存 import は今回まとめて書き換えない。
- hooks は `@/types/pageType` を import する。
- ヘッダーが読む Todo リストは `{ id: string; title: string; isHidden?: boolean }` だけ使う。`src/hooks/headerTodoList.ts` に `HeaderTodoList` を置く。`TodoList` 全体は移さない。

### 注入の境界

hooks と components は既定の機能実装を import しない。依存は必須引数にする（L-060）。テストは注入した偽物を渡す。

| 境界 | 注入する場所 | 渡すもの |
| --- | --- | --- |
| ヘッダー同期 | `src/layouts/Header.tsx`（layouts は features を参照できる） | `HeaderSyncDeps` |
| ヘッダーメニューのデータ読み書き | `Header.tsx` | `HeaderMenuDataDeps` |
| 認証同期 | `src/features/auth/context/AuthProvider.tsx` | `AuthSyncDeps`。日付キー移行の side-effect import もここで行う |
| 通知の予約 | `src/app/AppClientProviders.tsx`（`"use client"`）。`layout.tsx` は `ClientProviders` ではなくこれを使う | `hasNotificationPermission`、`createNotificationSchedules`、`scheduleNotifications`（いずれも `@/features/notification`）と `getRoutines`（`@/lib/storage`） |
| 認証ガード | `src/features/auth/AuthenticatedPage.tsx`（`"use client"`）。`page.tsx` はこれを使う | `user`、`loading`、`LoginPage` |

通知の注入は次の 1 通りだけにする。

- `routineNotificationScheduling.ts` の `scheduleRoutineNotificationsIfPermitted` は、上の 4 関数を必須引数で受け取る。許可が無いときは何もしない。予定が 0 件のときは `scheduleNotifications` を呼ばない。この分岐はここ以外に置かない。
- `useRoutineNotificationScheduling` と `usePWAInstaller` は同じ 4 関数を必須引数で受け取り、下へ渡す。
- `ClientProviders` は同じ 4 関数を必須 props で受け取り、`usePWAInstaller` へ渡す。`ClientProviders` 自身は features を import しない。完成済みの予約関数は受け取らない。
- `AppClientProviders` は実関数を import し、`ClientProviders` に渡す。0 件スキップをここでは実装しない。

`AuthGuard` は `useAuth` を呼ばない。

表示の分岐（読み込み中 → ローディング、未認証 → `LoginPage`、認証済み → children と `key={user.uid}`）は現状と同じ。未認証のまま children は出さない（L-463）。`AuthenticatedPage` が `useAuth` と `LoginPage` を読み、`AuthGuard` へ渡す。

### 同期の型

`HeaderSyncStatus` は hooks 側で今の `SyncStatus` と同じフィールドを持つ。hooks は `@/features/sync` の型を import しない。

`isSyncUploadCancelledError` は `HeaderSyncDeps` に含める。アップロード・ダウンロードのオプション（`warnOnLargePayload: true`、`reload: false`）は hooks 側の呼び出しを変えない。

### 挙動

画面の表示、同期、認証の購読、ローカル認証の条件、通知の 0 件時に登録しないこと、ログイン時の通知再登録の読み取り順は変えない。

### ドキュメント

`docs/02-development/architecture.md` の注意書きから、hooks と `AuthGuard` が features を参照している記述を外す。`src/lib/` が features を参照している記述は残す。

## 受け入れ条件

1. `rg -n '@/features' src/hooks src/components` が 0 件。テストとストーリーを含む。
2. `PageType` と `VALID_PAGES` の定義は `src/types/pageType.ts` だけ。旧ファイルは再 export する。
3. 注入した依存は TypeScript 上必須で、省略すると型エラーになる。既存の同期・メニュー・認証・通知・`AuthGuard` のテストは、偽物を明示して通る。
4. 依存を次の段へ渡す各段に、渡した関数の同一性を `toBe` で確かめるテストがある。入口のテストが直下をモックしていても、その先の段は別テストで固定する。葉のテストが偽物を直接渡すだけでは足りない。次の段をすべて見る。

   - 同期: `Header` → `useHeaderSyncController` → `useHeaderSync` → `useHeaderSyncStatus` と `useHeaderSyncActions` → `headerSyncState` / `headerSyncActions`
   - メニュー: `Header` → `useHeaderMenuController` → `useHeaderMenuControllerActions` → `useHeaderMenuActionBindings` → `useHeaderMenuItems` → `getHeaderMenuItemData`
   - 認証: `AuthProvider` → `useAuthSync` → `useAuthStateChangedHandler` と `useAuthSyncSubscription`
   - 通知: `AppClientProviders` → `ClientProviders` → `usePWAInstaller` → `useRoutineNotificationScheduling` → `scheduleRoutineNotificationsIfPermitted`
   - 認証ガード: `AuthenticatedPage` → `AuthGuard`（`useAuth` の `user` / `loading` と `LoginPage`）

   いずれかの段で別の関数に差し替えると、その段のテストが落ちる。`AuthProvider` のテストが無ければ追加する。
5. `architecture.md` の hooks / components の例外記述が無い。
6. lint、typecheck、typecheck:functions、`npm test -- --runInBand` が通る。

## やらないこと

- `src/lib/` から features への参照の解消
- features どうしの依存整理
- `PageType` の値や有効ページの追加・削除
- 認証・同期・通知の契約変更
- `TodoList` 型の `src/types` への移動

## 知見

- L-060: 注入する依存は必須にする。入口だけ、または葉だけを見ると、途中の段で別関数に差し替えても落ちない。受け入れ条件 4 のとおり、依存を渡す各段で同一性を確かめる。
- L-463: AuthGuard は loading 中と未認証のときに保護コンテンツを出さない。注入後も同じ。

## 検討した案

1. **推奨:** 型は `src/types`、操作は境界で注入。hooks を features 配下へ移さない。
2. 違反しているフックと `AuthGuard` を features へ移す。完了条件は満たすが、カードの「引数か注入」ではない。
3. hooks 内で機能モジュールを動的 import する。import 文が残るか、依存が隠れる。採用しない。
