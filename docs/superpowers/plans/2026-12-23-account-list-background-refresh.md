# アカウント管理で、一覧を出したまま読み直す 実装プラン（#131）

設計: `docs/superpowers/specs/2026-12-23-account-list-background-refresh-design.md`

各タスクは、失敗するテストを先に書いて進める。コミットは最後にまとめて行う。タスク 1・2 の場所は `src/features/account-admin/`。

## タスク 1: 読み直しの状態を、最初の読み込みから分ける

- `useAccountAdminStatusState.ts`・`accountAdminStatusStateResult.ts`: `refreshing`・`setRefreshing` を足す（初期値は偽）
- `accountAdminLoadActions.ts`: `createLoadAccountsAction` は `hasLoaded: () => boolean` を受け取り、一度も取得できていなければ今と同じ `setLoading(true)`、取得済みなら `setRefreshing(true)` で始める。`isLatest: () => boolean` を受け取り、`await` の後の更新（一覧・エラー・`setLoading(false)`・`setRefreshing(false)`）は最後に始めたものだけが行う。失敗の記録（`logError`）は、最後でなくても残す
- `useLoadTracker.ts`（新規）・`useAccountAdminDataState.ts`: 読み直しの番号と、取得できたかどうかを `useLoadTracker` が `useRef` で持ち、`isLatest`・`hasLoaded`・`markLoaded` を渡す。番号は、呼ばれるたびに action を作る前に進めて控える。`markLoaded` は、最後に始めた読み直しが成功して一覧を入れる所でだけ呼ぶ
- `accountAdminDataStateResult.ts`・`accountAdminDataResult.ts`・`accountAdminPageStateResult.ts` で `refreshing` を画面まで渡す
- テスト: 失敗と、捨てた古い成功では `markLoaded` を呼ばない。取得済みなら `loading` を変えない。最初の取得に失敗した後は `loading` を真にする。先に始めた方が後から成功・失敗しても、状態を変えない。既存の `accountAdminLoadActions`・`useAccountAdminDataState`・`…StatusStateResult`・`…DataStateResult`・`…DataResult`・`…PageStateResult`・`accountAdminHooks`・`accountAdminLogic` のテストと、`createLoadAccountsAction` を直接呼ぶ `accountAdminDataActions.test.ts`、戻り値を完全一致で比べる `useAccountAdminStatusState.test.tsx` を合わせる

## タスク 2: 画面

- `AccountAdminToolbar.tsx`: `busy`（「更新」を `aria-disabled` にし、押しても呼ばない）と `refreshing`（「更新中...」と出す）を受け取る。文言は `locales/ja.json` の `toolbar.refreshing` と `helpers.ts` の `ACCOUNT_ADMIN_TOOLBAR_TEXT` に足す。stories にも足す
- `AccountAdminPage.tsx`: `actionLoading || refreshing` を、表と「更新」ボタンに渡す。入力欄の送信ボタンは、今と同じく `actionLoading` だけを見る（「作成中...」の文言に使っているため）
- `AccountsTable.tsx`: 受け取る値を `busy` に改め、「編集」「削除」をその間は `aria-disabled` にして、押しても呼ばない。見た目は今の無効と同じ
- `AccountAdminToolbar.tsx` に `role="status"` の領域（見た目には出さない）を常に置き、読み直しの間だけ文言を入れる。`AccountAdminErrorAlert.tsx` に `role="alert"` を付ける
- 行に `src/hooks/useFocusFallbackOnRemove.ts` を使い（待つ間に同じ行の「編集」へ移っていても拾うため）、行が消えたら見出し（`tabIndex={-1}`）へフォーカスを移す。行を部品 `AccountsTableRow.tsx` に分ける
- 既存のテストと stories を合わせる: `accountAdminForms.test.tsx`・`accountAdminComponents.test.tsx`・`AccountsTable.stories.tsx`・`AccountAdminToolbar.stories.tsx`
- テスト: 作成・変更・削除の書き込みを止めている間、「更新」「編集」「削除」が `disabled` 属性を持たず、押しても何も呼ばれない。書き込みの失敗と読み直しの失敗の後は、また押せる。フォーカスの行き先（設計の条件 7）、読み上げの領域、最初の取得に失敗した後の「更新」。`AccountAdminPage.refresh.integration.test.tsx`（新規）で、`accountService` と `useAuth` だけを差し替えて描画し、更新・変更・作成・削除のそれぞれで、読み直しを止めている間も一覧が残ること、「更新中...」が出ること、終わると新しい内容になること、その間は「更新」「編集」「削除」が押せないことを確かめる。「更新」の間に変更を送り、先の読み直しが後から届く場合も確かめる。失敗と、最初の読み込みも確かめる

## タスク 3: 管理者の確認を同時に始める

- `src/hooks/authSyncAdminActions.ts`: `Promise.all([ensureAccountRecord(...), checkIsAdmin(...)])` にし、2 つ目の結果を使う
- テスト: 片方を止めてももう片方が始まる。記録の確認が終わる前は管理者にしない。どちらが失敗しても管理者にしない。ログインが変わったら使わない、の今のテストは残す

## タスク 4: 計測・検証

- 計測: `.claude/dev-flow/measure-admin.tsx.txt`（新規。git 管理外。Jest が拾わない名前にする）を、作業ツリーの外に複製した変更前（main）と変更後の `src/features/account-admin/__tests__/` に `.test.tsx` として置いて動かす。`accountService` と 2 つの確認に 400 ミリ秒の遅れを入れ、「更新」と名前の変更で一覧が消えている時間と、管理者かどうかが決まるまでの時間を各 5 回測って中央値で比べる。短くなければコミットせず、設計に戻る
- `AccountsTable` に、削除を押すと少し後に行が消える story を足し、Chromium で、削除の後のフォーカスが見出しへ移ることを play で確かめる（jsdom は、無効にしたボタンからフォーカスが外れる動作を再現しない）
- `npm run verify` と、変更したファイルの prettier
