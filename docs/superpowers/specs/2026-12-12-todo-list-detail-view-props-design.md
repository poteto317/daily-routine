# TodoListDetailView の JSX と props 組み立ての分離

かんばん #72。

## 1. 現状

`TodoListDetailView`（`TodoListDetailView.tsx:75`）は約 219 行。フック結果の分割代入と、子部品への props 配線と、ページ JSX が同居している。子（`TodoListHeader` 等）自体は既に分かれている。

`list-long-functions.mjs src/features/todo-lists` で `TodoListDetailView` が先頭（219 行、既定閾値 45）。

## 2. 方針（採用）

| 決定 | 内容 |
| --- | --- |
| props 組み立て | 純関数 `mapTodoListDetailViewSections(composition, viewProps)` が chrome / body 用の props を返す。フックは呼ばない。行数を抑えるため chrome 用と body 用の補助関数に分けてよい |
| viewProps | composition 戻りに無い値: `list`, `categories`, `clipboardItems`, `onClearClipboardAction`, `onUpdateItemBgColorAction`, `onUpdateItemCategoryAction`, `onToggleItemAction`, `onDeleteItemAction`, `onIndentItemAction`, `onOutdentItemAction`。`historyControls` は公開 props どおり optional |
| JSX | `TodoListDetailChrome` / `TodoListDetailBody`。セクション props を子へ spread して JSX 行数を抑える |
| 外枠 | 背景 `div` → `main`（`max-w-2xl mx-auto px-4 py-8`）→ `CardPanel` は `TodoListDetailView` に残す。view は props を一塊で受け、個別分割代入しない |
| 公開 API | `TodoListDetailView` の props 型とコンポーネント名は変えない |
| 計測 | `TodoListDetailView`・mapper（補助含む一覧に出る関数）・Chrome・Body がいずれも 44 行以下 |

## 3. 非目標

- composition / 各フックの再設計
- 子部品の見た目・挙動変更
- `TodoListDetail.tsx` など他の長い関数

## 4. 受け入れ

1. `TodoListDetailView` は composition を呼び、mapper の結果を Chrome と Body に渡し、外枠を描くだけにする。
2. `TodoListDetailView.test.tsx` の既存断言（composition 引数、表示、historyControls、Toolbar / StatusBar への委譲）が緑。
3. mapper 単体テスト必須。composition の代表フィールドに加え、viewProps の `list` / `categories` / `clipboardItems` / `historyControls` / `onClearClipboardAction` と item 系ハンドラが、Header / Sortable / AddForm / StatusBar / Toolbar の現行キー（リネーム後の Action 名含む）へ載ることを固定する。
4. 画面の表示順（ヘッダー→進捗→ツールバー→状態バー→一覧→追加フォーム）は変えない。view テストで testid の出現順を固定する。状態バーの testid も表示断言に含める。
5. リポジトリルートで `list-long-functions.mjs src/features/todo-lists` を実行し、`TodoListDetailView` / mapper 関連関数 / Chrome / Body が 45 行未満（44 行以下）。

## 5. テスト観点

- 既存の view テストが分割後も委譲を見る（子を mock したまま Chrome/Body がそれらを描く。Chrome/Body 自体は mock しない）。
- mapper 単体テスト必須。
- testid 順: `list-header` → `progress-bar` → `toolbar` → `action-status-bar` → `sortable-items` → `add-form`。
