# 画面のコードの先読みと、設定画面のコードの切り離し 実装プラン（#128）

設計: `docs/superpowers/specs/2026-12-23-page-code-preload-design.md`

各タスクは、失敗するテストを先に書いて進める。コミットは最後にまとめて行う。

## タスク 1: 設定画面のコードの切り離し

- `src/features/pomodoro/usePomodoroTimerInitialState.ts` と `src/features/todo-lists/useTodoListManagementMenuOrder.ts` の import を `@/features/settings/storage` に替える
- `src/features/settings/index.ts` と `__tests__/index.test.ts` を削除し、`src/__tests__/untested-modules-smoke.test.tsx` の項目を消す。`jest.mock("@/features/settings")` を使う 4 つのテストの対象を `@/features/settings/storage` に替える

## タスク 2: 画面のコードの読み込みを 1 か所にまとめる

- `src/features/routine/pages/pageLoaders.ts`（新規）: `PAGE_LOADERS`（画面の種類 → `() => import(…).then(部品)`。型は `Record<FeaturePageType, () => Promise<ComponentType>>`。`FeaturePageType` もここで公開する）、`loadPage(page)`（読み込み、終わった部品を控える）、`getLoadedPage(page)`、`preloadPage(page: PageType)`（ホームなら何もしない。失敗は捨てる）、テスト用に控えを消す関数。`FeaturePage` や `PageLayout` は import しない（循環を避ける）
- `lazyPageComponents.ts`・`pageComponentRegistry.ts`・`PageDynamicFallback.tsx` と、そのテストは削除する。`PageLayout.error.test.tsx` は `<FeaturePage page="settings" />` を使う形に替える（`next/dynamic` は使わない）。`import()` は今と同じ個別の分割になる
- `FeaturePage.tsx`（新規）: `page` を受け取り、state は `{ Component }`・`{ error }`・`null` のどれか（部品は関数なので、そのまま `useState` に渡すと呼ばれてしまう）。初期値は `getLoadedPage(page)` から作る。無ければ effect で `loadPage(page)` を待ち、部品かエラーを state に入れる（離れた後の結果は捨てる）。部品があれば描き、エラーなら描画中に投げ、どちらも無ければ `PageContentLoading` を描く。`pageComponentResolver.ts` は `createElement(FeaturePage, { key: page, page })` を返す
- テスト: 画面の種類と期待する部品の表を `it.each` で回し、`loadPage(page)` が各画面のモジュールの部品と同一である、`VALID_PAGES` との一致、済んでいれば最初の描画で `status` が出ない、済んでいなければ出る、取得に失敗すると `PageLoadErrorBoundary` の失敗の画面になる、取得中に `page` が替わると前の画面の結果を捨てる（key 無しで `rerender` し、取り消しを外すと落ちることも確かめる）、先読みの失敗を捨てて次は取得し直す。ホームの判定は型の検査で守る（外すと `loadPage` に渡せない）。控えはテストごとに消す

## タスク 3: メニューから先読みを呼ぶ

- `HeaderMenuItemButton.tsx`: `onPointerEnter` と `onFocus` で `onPreload(item.route)` を呼ぶ（指で触れたときも `pointerenter` が起きる）
- 2 つの stories と `HeaderMenuItemButton.test.tsx` に `onPreload` を足す
- `HeaderMenuPanel.tsx`・`HeaderMenu.tsx`: `HeaderMenu` が `preloadPage` を渡す
- テスト: マウス・フォーカスで、その項目だけが呼ばれる。メニューを開いただけではホーム以外を呼ばない

## タスク 4: 文書・計測・検証

- 設計にある 3 つの文書
- 計測: `measure-preload.mjs`（新規。git 管理外）。変更前（main）と変更後のビルドを Chromium で開き、Service Worker を止め、毎回新しいコンテキストで、設計の条件 7 の 2 種類を各 6 回交互に測って中央値で比べる。遅れは、ホームの表示と通信が落ち着いてから `/_next/static/chunks/` に入れる。マウスは `hover()` の 200 ミリ秒後に押し、指は CDP の `Input.dispatchTouchEvent` で触れて 80 ミリ秒後に離す（`pointerenter` が起きることを先に確かめる）。起点は `click`、終点は画面の見出しが出た時点とし、ページ内の `performance.now()` で測る。合格は、すべての条件で変更前より短い、または少ない。満たさなければコミットせず、設計に戻る
- 取得の回数: 先読みが済んだ後と途中のそれぞれで押し、同じ JS の URL への要求が 1 回だけであることを Chromium で確かめる
- 切り離し: ポモドーロと Todo リスト管理を開いたとき、設定画面にしか無い部品の文言を含むチャンクが要求に無いことを確かめる。同じ判定が変更前では「ある」になることも確かめる（今はチャンクがすべて共有になっていて、一覧の差では見つからない）
- 先読みの失敗: 取得を 1 回だけ失敗させ、その後に押すと表示されることを Chromium で確かめる
- `npm run verify` と、変更したファイルの prettier
