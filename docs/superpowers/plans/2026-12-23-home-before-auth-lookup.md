# 前回ログインした端末では、認証の照会を待たずにホームを表示する 実装プラン

設計: [2026-12-23-home-before-auth-lookup-design.md](../specs/2026-12-23-home-before-auth-lookup-design.md)

各タスクは、失敗するテストを先に書き、最小の実装で通す。コミットは計測で改善を確かめた後にまとめて行う。

## タスク 1: 前回のユーザーの記録

- [ ] `src/lib/storage/lastSignedInUid.ts` を作る。`getLastSignedInUid(): string | null`、`saveLastSignedInUid(uid: string): void`、`clearLastSignedInUid(): void`。キーは `last-signed-in-uid`。localStorage を読めない・書けないときは例外を投げず、読み取りは `null` を返す。保存は、値が違うときだけ、古い記録を消してから書く。`setUnscopedStorageItem` は変更の世代を進めるので使わず、localStorage を直接使う
- [ ] `src/services/authService.ts` の `signOutUser` で、`setCurrentUserId(null)` と同じ時点（`firebaseSignOut` より前）に記録を消す
- [ ] テスト: `src/lib/storage/__tests__/lastSignedInUid.test.ts`（保存・消去・読み書きの例外・保存に失敗したら前の uid が残らない・変更の世代と `local-data-updated-at` が変わらない）、`src/services/__tests__/` の authService のテスト（SDK のログアウトが終わる前に消えている）

## タスク 2: 暗黙の匿名ログインの廃止

- [ ] `src/lib/firebase-modules/auth.ts` の `getOrCreateUser` を `getSignedInUser(): Promise<User>` にする。`auth.authStateReady()` を待ち、`currentUser` が無ければ `FirebaseError`（コード `auth/no-current-user`）を投げる。文言は `src/lib/locales/ja.json` に置く
- [ ] 呼び出し元（`apiKeyService.ts`、`syncLatest.ts`、`userDocWatch.ts`、`download.ts`、`upload.ts`、`snapshots.ts`、`src/lib/firebase.ts`）とコメント、テストの代役の名前を変える
- [ ] テスト: `auth.test.ts` で、照会の前は解決しない、終わると同じユーザーを返す、未ログインならエラーになり `signInAnonymously` を呼ばない。`userDocWatch.test.ts` で、2 回とも失敗したときに購読が始まらない

## タスク 3: 照会前の表示

- [ ] `AuthContextType` に `provisionalUid: string | null` を足す
- [ ] `src/hooks/useAuthSyncSubscription.ts` で、Firebase が設定されているとき、`onAuthStateChanged` の登録の前に記録を読む。あれば `setCurrentUserId` → `migrateToUserStorage` → `runDateKeyMigrationOnce` の後に `setProvisionalUid(uid)` を呼ぶ。準備の 3 つは `applyAuthenticatedUserState` と共通の関数（`prepareUserStorage(uid)`）にする
- [ ] 照会の結果を受けたら `provisionalUid` を `null` にする。ログイン中なら uid を記録し、未ログインなら記録を消す。どちらも Firebase が設定されているときだけ行う
- [ ] `onAuthStateChanged` の登録に失敗したときも `provisionalUid` を `null` にする
- [ ] `AuthGuard` に `provisionalUid` を渡し、`user?.uid ?? provisionalUid` があれば、それを key にして子を出す
- [ ] `src/features/auth/AuthenticatedPage.tsx` から `provisionalUid` を `AuthGuard` に渡す。`AuthContextType` の値を直接作る stories（`TestMatrixPage`、`LoginPage`、`PageLayout`、`Header`）と `AccountAdminPage.test.tsx` にも項目を足す。`AuthenticatedPage.test.tsx` で受け渡しを確かめる
- [ ] `src/app/loadHome.ts` の `warmHome` は、記録があれば照会を待たずに `loadHome()` を呼ぶ
- [ ] テスト: `useAuthSyncSubscription.test.tsx`（準備の順序、記録なし、登録の失敗）、`AuthProvider` と `AuthenticatedPage` の実物を使う結合テスト（記録あり → 子が出る。同じ uid なら子の入力が残りマウントは 1 回。別の uid なら作り直して記録も更新。未ログインならログイン画面になり記録が消える。Firebase が未設定なら記録を読まず、保存も消去もしない）、`AuthGuard.test.tsx`（照会中に子を出す、同じ uid で作り直さない、別の uid で作り直す）、`loadHome.test.ts`（記録があれば照会前に取得）

## タスク 4: 照会中の操作

- [ ] `HeaderSyncButton` に `disabled` を足し、`Header` から `loading` を渡す。`HeaderMenu` → `HeaderMenuPanel` → `HeaderMenuFooter` にも `isLogoutDisabled` を渡し、ログアウトのボタンを `disabled` にする。新しい props は渡し忘れを型で見つけられるよう必須にし、`AuthGuard`・`HeaderSyncButton`・`HeaderMenu`・`HeaderMenuPanel`・`HeaderMenuFooter` の stories も直す
- [ ] `src/hooks/header-menu-interaction/focusMenuItem.ts` は、押せない項目を除いて移動先を決める（除かないと、照会中に矢印キーと Tab が効かなくなる）
- [ ] `BugReportPage` は、`loading` の間は入力欄の代わりに読み込み中の文を出す
- [ ] `src/features/routine/helpersSync.ts` の `syncRoutinesToFirebase` は、呼び出した時点の `currentUser` があれば今と同じくそれを送信者に固定する。無いときだけ `auth.authStateReady()` を待って読み直す
- [ ] テスト: `HeaderSyncButton.test.tsx`、`HeaderMenuFooter.test.tsx`、`Header.wiring.test.tsx`、不具合報告の画面（照会中・匿名・ログイン済み）、アカウント管理とテスト表（照会中に内容も「権限なし」も出ない。既存のテストで足りればそれを使う）、`helpersSync` のテスト（照会前は送らない、終わると 1 回送る、別の uid・未ログインなら送らない。照会中に続けて編集すると、呼んだ順に送って最後の内容が残る。`helpers.test.setup.ts` と `routineHelpers.test.setup.ts` の `mockAuth` に `authStateReady` を足す）、`focusMenuItem` のテスト

## タスク 5: 文書・計測・確認

- [ ] `docs/02-development/architecture.md`（`auth.ts` と `authService.ts` の説明、起動の流れ）、`docs/04-reference/features.md`（574 行付近の匿名ログインと認証の説明、LocalStorage のキー一覧）、`docs/01-getting-started/SYNC_SETUP.md`（19 行の匿名ログイン）、`docs/01-getting-started/ONBOARDING.md`（53 行付近の移行の時期）、`docs/03-testing/README.md`、`docs/03-testing/test-matrix.md`（認証の確認項目）を実装に合わせる
- [ ] `measure-lookup.mjs` で、照会の応答を 500ms・2 秒遅らせ、変更前（main の 5b797fd2 と画面のコードが同じビルド）と変更後を別のポートで動かし、前後交互に各 6 回測って中央値を比べる。どちらも短くならなければコミットしない
- [ ] Chromium で確かめる: 保存したルーティンの名前が、照会の応答を止めたままでも見える。照会の結果が停止（`USER_DISABLED`）ならログイン画面になり、匿名ログイン（`accounts:signUp`）の要求が 0 件で、次の起動でホームが先に出ない。照会中は同期とログアウトを押せない。照会の通信が失敗しても、ホームが出たままで記録が残る
- [ ] テスト全件、lint、型チェック、ビルド、CSP と Service Worker の検査が通る
