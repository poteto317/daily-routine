# Plan: TodoListDetailView の JSX と props 分離

設計: `docs/superpowers/specs/2026-12-12-todo-list-detail-view-props-design.md`

## Global Constraints

- `TodoListDetailView` の公開 props を変えない。
- composition フックは view 内でのみ呼ぶ。mapper は純関数。
- 表示順はヘッダー→進捗→ツールバー→状態バー→一覧→追加フォーム。
- 完了の行数判定はリポジトリルートで  
  `node ~/Desktop/dev-flow-kit/scripts/node/list-long-functions.mjs src/features/todo-lists`
- View / mapper 関連 / Chrome / Body は各 44 行以下。
- View は props を一塊で受け、個別分割代入しない。
- Chrome / Body はセクション props を子へ spread する。

## Step 1 — 計測の記録

リポジトリルートで:

```bash
cd /Users/mash/Desktop/daily-routine
node ~/Desktop/dev-flow-kit/scripts/node/list-long-functions.mjs src/features/todo-lists
```

Expect: `TodoListDetailView` が 219 行前後で一覧先頭。

## Step 2 — mapper

追加 `src/features/todo-lists/mapTodoListDetailViewSections.ts`。

入力: composition の戻り値 + viewProps `{ list, categories, clipboardItems, historyControls?, onClearClipboardAction, onUpdateItemBgColorAction, onUpdateItemCategoryAction, onToggleItemAction, onDeleteItemAction, onIndentItemAction, onOutdentItemAction }`。`historyControls` は optional。
行数が 44 を超えそうなら `mapTodoListDetailChromeProps` / `mapTodoListDetailBodyProps` に分ける。

出力:

```ts
{
  chrome: { header, progress, toolbar, statusBar },
  body: { sortableItems, addForm },
}
```

各キーは既存子コンポーネントの props 型に合わせる（`TodoListHeaderProps` 等）。

単体テスト `mapTodoListDetailViewSections.test.ts`:

- `viewState.hideCompleted` が `chrome.toolbar.hideCompleted` になる
- `toolbar.handleUpdateAllItemsBgColor` が `onUpdateAllItemsBgColorAction` になる
- `historyControls` が toolbar に載る
- `selection.hasSelection` / `clipboardItems.length` / `onClearClipboardAction` が statusBar に載る
- `list` / title 編集系が `chrome.header` に載る
- `categories` が `body.sortableItems.categories` に載る
- item 系ハンドラ（toggle/delete/indent/outdent/bg/category）が `body.sortableItems` の現行 Action キーに載る
- `body.addForm.inputRef` / `inputText`、`onChangeTextAction` ← `viewState.setInputText`、`onAddAction` ← `viewState.handleAdd`

## Step 3 — Chrome / Body

- `TodoListDetailChrome.tsx`: `{ header, progress, toolbar, statusBar }` を受け、`<TodoListHeader {...header} />` のように spread。順は header→progress→toolbar→statusBar。
- `TodoListDetailBody.tsx`: `{ sortableItems, addForm }` を spread。順は sortable→addForm。

## Step 4 — View を薄くする

`TodoListDetailView` は props を `TodoListDetailViewProps` のまま一塊で受ける。

1. composition 呼び出し（現行の引数マッピングを維持。必要な Action は props から直接渡す）
2. `mapTodoListDetailViewSections(composition, props)`（props を一塊のまま渡す）
3. 外枠（背景 div → `main.mx-auto` ではなく現行どおり `main` に `max-w-2xl mx-auto px-4 py-8` → CardPanel）+ Chrome + Body

分割代入の塊は mapper へ移す。

## Step 5 — 検証

```bash
cd /Users/mash/Desktop/daily-routine
npm test -- src/features/todo-lists/__tests__/TodoListDetailView.test.tsx src/features/todo-lists/__tests__/mapTodoListDetailViewSections.test.ts --no-coverage
node ~/Desktop/dev-flow-kit/scripts/node/list-long-functions.mjs src/features/todo-lists
# TodoListDetailView / mapper / Chrome / Body が一覧に出ない（各 45 行未満）

view テストに testid 順を足す:
`list-header`, `progress-bar`, `toolbar`, `action-status-bar`, `sortable-items`, `add-form`
```

既存 `TodoListDetailView.test.tsx` は子 mock のまま緑であること。Chrome/Body を mock して委譲テストを空振りさせない。

## Step 6 — ドキュメント

設計・本プランを実装と別コミットにする。
