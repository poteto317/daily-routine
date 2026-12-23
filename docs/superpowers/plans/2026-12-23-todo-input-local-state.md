# Todo の文字入力で全項目を描画し直さない 実装プラン（#127）

設計: `docs/superpowers/specs/2026-12-23-todo-input-local-state-design.md`

各タスクは、失敗するテストを先に書いて進める。コミットは最後にまとめて行う。パスは `src/features/todo-lists/` の下。

## タスク 1: 追加欄

- `TodoListAddForm.tsx`: 文字の state と入力欄の ref を持つ。props は `onAddAction(title: string)` だけ。追加の判定と、空にしてフォーカスを外す処理は、今の `useTodoListDetailAddAction`・`addTodoItemFromDetailInput` を部品から使う。この 2 つから `listId` を外し、`onAdd(title)` にそろえる
- `mapTodoListDetailViewSections.ts`: `onAddAction: (title) => props.onAddItemAction(props.list.id, title)` を組み立てる
- `useTodoListDetailFormState.ts`・`todoListDetailFormStateResult.ts`・`useTodoListDetailInputState.ts` と、そのテストを削除する（使われていない `dragOverIndex` も消える）。使う側の `useTodoListDetailViewState.ts`・`todoListDetailViewStateResult.ts` と、そのテストを合わせる
- `useTodoListDetailViewComposition.ts`: `useTodoListDetailViewState` に `onAddItem` を渡すのをやめる（`useTodoListInteractionMode` へは残す）
- 直す既存のテスト: `useTodoListDetailAddAction`・`todoListPageViewActions`・`TodoListAddForm`・`mapTodoListDetailViewSections`・`useTodoListDetailViewComposition`・`TodoListDetailView`
- テスト: 追加で空になりフォーカスが外れる、空白だけなら文字もフォーカスもそのまま、変換中の Enter

## タスク 2: 項目の編集

- `useEditingTitleRef.ts`（新規。項目とリスト名で共用）: 入力中の文字の ref を持ち、参照が変わらない `readTitle(): string` と `writeTitle(title: string): void` を返す。ref を作る hook の中で、読み書きの関数を hook でない関数へ渡すと `react-hooks/refs` に当たるので、分ける
- `useTodoListDetailItemEditingState.ts`: `editingItemTitle` の state をこの hook に替え、`readEditingItemTitle` と `writeEditingItemTitle` として返す。`startEditItem(itemId, currentTitle)` は今と同じ形で、今の名前を書き込む
- `useTodoListDetailItemEditingActions.ts`: `commitEditItem(itemId)` は、`readEditingItemTitle` で読んだ文字を渡す
- `TodoEditingTitleInput.tsx`（新規。項目とリスト名で共用）: 編集中だけ出る入力欄。`useState(readTitleAction)` で最初の値を読み、入力のたびに自分の state と `onChangeTitleAction` の両方へ書く。Enter・Escape・フォーカスが外れたときの処理を今のコードから移す。`autoFocus`・`inputRef`・`className`・`aria-label`・`data-item-id` は使う側が渡す
- `TodoItemTitleArea.tsx`: `editingTitle: string` を `readEditingTitleAction` に替え、編集中は `TodoEditingTitleInput` を出す
- `useTodoListDetailItemEditing.ts`・`SortableTodoListItem.tsx`・`mapTodoListDetailViewSections.ts`・`todoListDetailItemEditingStateResult.ts`・Storybook: 名前を合わせる
- 直す既存のテスト: `useTodoListDetailItemEditing`・`…State`・`…Actions`、`todoListDetailItemEditingStateResult`・`todoListDetailItemEditingResult`・`todoListDetailEditingStateResult`、`useTodoListDetailEditingState`、`TodoItemTitleArea`、`TodoListSortableItems`
- 部品のテスト: 最初の値、変換中の Enter、Escape、フォーカスが外れたとき、`title` の props が替わっても文字が残る

## タスク 3: リスト名の編集

- `useTodoListDetailTitleEditingValueState.ts`・`…State.ts`・`…Actions.ts`: 同じく `useEditingTitleRef` に替え、`readEditingListTitle` を返す。フォーカスは今の `useTodoListDetailTitleEditingFocus` のままにする
- `TodoListHeader.tsx`: 編集中は `TodoEditingTitleInput` を出す
- 直す既存のテスト: `TodoListHeader`、`useTodoListDetailTitleEditing`・`…State`・`…ValueState`・`…Actions`、mapper とまとめる関数
- 結合テスト `__tests__/TodoListDetailEditing.integration.test.tsx`（新規。`TodoListDetail` を、実物の状態と保存で描画する。項目とリスト名の両方）
  - 編集を始めるとフォーカスが入る
  - Enter・フォーカスが外れる、のそれぞれで、別の名前と同じ名前なら保存が 1 回、空なら 0 回で、編集が閉じる
  - 確定の後と取り消しの後に、同じ項目・別の項目・リスト名を編集し直すと、今の名前から始まる
  - 親をフォーカスを移さない `fireEvent.click` で折りたたんで開くと、入力中の文字が残り、確定でその文字が保存される

## タスク 4: 描画の確認・計測・検証

- `__tests__/TodoListDetail.renderCount.test.tsx`（新規）: `SortableTodoListItem` を、`jest.requireActual` の実物を呼びながら回数を数える包みに替える。編集を始めた後に回数を 0 に戻し、3 つの欄のそれぞれで文字を入れても、`SortableTodoListItem` が 0 回のままであることを確かめる
- 計測: 変更前（main）と変更後のビルドで `measure-todo.mjs`（30・100・300 項目、CPU を 4 倍遅く、20 文字の中央値）を 3 回ずつ交互に動かし、3 回の中央値で比べる。合格は、追加欄と項目の編集の両方で、300 項目が変更前より短く、変更後の 30 項目との差が 2 ミリ秒以内。満たさなければコミットせず、設計に戻る
- `npm run verify`、Storybook の props、変更したファイルの prettier
