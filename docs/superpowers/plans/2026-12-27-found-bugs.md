# 調査で見つけた不具合の修正 実装プラン

**Goal:** 設計書 `docs/superpowers/specs/2026-12-27-found-bugs-design.md` の 6 件を直す。

**進め方:** タスクごとに、失敗するテストを書く → 失敗を確かめる → 直す → 通ることを確かめる。コミットは最後に責務ごとに分ける。対象のテストは `npx cross-env TZ=Asia/Tokyo jest <パス>` で動かす。

**気をつける知見:** L-472、L-457、L-181、L-8458。

## Task 1: テーマのクラスを 1 つの関数で付ける

**Files:** 作成 `src/lib/documentTheme.ts`・`src/lib/__tests__/documentTheme.test.ts`。変更 `src/hooks/themeEffectActions.ts`・`src/features/settings/state/theme.ts`・`src/features/settings/__tests__/theme.test.ts`

- [ ] `theme.test.ts` に次を足し、失敗を確かめる。`beforeEach` では `light` も外す。
  - `applyTheme("light")` の後、`light` が付き `dark` が無い（OS がダーク）。
  - `light` が付いた状態から `applyTheme("dark")`・`applyTheme("auto")` にすると `light` が外れる。
- [ ] `documentTheme.test.ts` に、設計書の表の 3 行（未知の値を含む）と、`light`・`dark` では `prefersDark` を呼ばないことのテストを書く。
- [ ] `documentTheme.ts` を作る。

```ts
type Theme = "light" | "dark" | "auto";

/** prefersDark は OS の設定に従うとき（auto）だけ呼ぶ */
export const applyThemeToDocument = (
  theme: Theme,
  prefersDark: () => boolean,
): void => {
  const { classList } = document.documentElement;
  classList.remove("light", "dark");
  if (theme === "light" || theme === "dark") {
    classList.add(theme);
    return;
  }
  if (prefersDark()) classList.add("dark");
};
```

- [ ] `themeEffectActions.ts` の同名の関数を消し、`applyThemeToDocument(getSafeTheme(), () => mediaQuery.matches)` にする。`theme.ts` は `applyThemeToDocument(theme, () => window.matchMedia("(prefers-color-scheme: dark)").matches)` にする。

## Task 2: 差し込む文字列を関数で渡す

**Files:** 変更 設計書 2 節の 10 ファイルと、それぞれのテスト（無ければ作成）

- [ ] 10 か所それぞれについて、値に `$&` と `$'` を含めても、そのまま文面に入ることを確かめるテストを足し、失敗を確かめる。
- [ ] 第 2 引数を `() => 値` にする。

## Task 3: カレンダーのアイコン

**Files:** 変更 `src/config/locales/ja.json`・`src/config/__tests__/index.test.ts`

- [ ] メニューのすべての `icon` に `\uFFFD` が無いテストと、カレンダーのアイコンが画面の題名の絵文字と同じことのテストを足し、失敗を確かめる。
- [ ] `icon` を `🗓️` にする。

## Task 4: 日記の今日を日本時間にする

**Files:** 作成 `src/features/journal/__tests__/jstTodayBoundary.test.tsx`。変更 `src/features/journal/utils/journalDate.ts`・`storageEntries.ts`・`useJournalPageFormState.ts`・`useJournalPageState.ts`・`useJournalSaveEntryAction.ts`・`useJournalUpdateEntryAction.ts`・`JournalPage.stories.tsx`・既存の日記のテスト・`src/__tests__/reactCompilerToday.contract.test.ts`・`package.json`・`.github/workflows/ci.yml`・`docs/03-testing/README.md`・`src/features/budget/__tests__/jstTodayBoundary.test.ts`

- [ ] 境界のテストを書く。時刻は `2026-03-07T15:30:00.000Z`（日本時間 3 月 8 日 0:30）。次を別々の `it` にし、`TZ=UTC` でそれぞれの失敗を確かめる。
  - `useJournalPageState` の `today` が `2026-03-08`。
  - `useJournalPageState` で題名を入力すると、`dateInput` が `2026-03-08` に決まる。
  - 日付を入れずに保存すると、`2026-03-08` の記録になる。
  - 前日の記録の日付を `2026-03-08` に変えて更新でき、未来日として拒否されない。
  - `2026-03-07` と `2026-03-08` の記録を日付を指定して用意すると、`getTodayJournalEntry` は後者を返す。
- [ ] `getTodayDateString` を消す。`useJournalPageState` は `useJstTodayKey()`、他は `getTodayString` を使う。`journalDate.test.ts` の `getTodayDateString` のテストは消す（同じ内容は `src/lib/__tests__/storage.jst-date-time.test.ts` にある）。
- [ ] 契約テストの `TODAY_TARGETS` に `useJournalPageState.ts`（`hookCall: "useJstTodayKey("`）を足す。`dependencies` は `["today"]`。
- [ ] npm スクリプトを `test:jst-boundary` に変え（`verify:fast` の中も）、2 つのファイルを渡す。

## Task 5: 「下に追加」を復活させる

**Files:** 作成 `src/features/todo-lists/todoListItemInsertBelow.ts` とそのテスト、`src/features/todo-lists/__tests__/TodoListDetail.insertBelow.test.tsx`。変更 `todoListItemContentMutations.ts`・`todoItemDetailActions.ts`・`todoItemPageStateActions.ts`・`todoListDetailItemHandlers.ts`・`useTodoListInlineInsert.ts`・`useTodoListInteractionMode.ts`・`useTodoListDetailViewComposition.ts`・`TodoListDetailView.tsx`・`TodoListSortableItems.tsx`・`SortableTodoListItem.tsx`・`TodoItemActionMenu.tsx`・`TodoItemActionMenuInsertButton.tsx`・既存のテストと Story・`e2e/todo-list.spec.ts`

- [ ] 純粋な関数の単体テストを設計書「テスト」の状態ごとに書き、失敗を確かめてから実装する。

```ts
export type InsertBelowTarget = { itemId: string; asFirstChild: boolean };

/** 対象が見つからなければ null */
export const insertItemBelow = (
  items: TodoListItem[],
  newItem: TodoListItem,
  target: InsertBelowTarget,
): TodoListItem[] | null;

export const hasVisibleDescendant = (
  items: TodoListItem[],
  index: number,
  visibleItemIds: ReadonlySet<string>,
): boolean;

export const canInsertItemBelow = (
  item: TodoListItem,
  isBlockAnchor: boolean,
): boolean; // !(isBlockAnchor && isItemCompleted(item))
```

- [ ] `addItemToList(lists, listId, item, insertBelow?)` は、`insertItemBelow` が `null` を返したときと指定が無いときに、`addItemPosition` に従って入れる。`onAddItem` から `addTodoItemToLists` までの `insertAfterIndex` を `insertBelow` に替える。
- [ ] `useTodoListInlineInsert` の `handleInlineAdd(asFirstChild: boolean)` は、自分の `insertAfterId` を `itemId` にして `onAddItem` を呼ぶ。
- [ ] `useTodoListInteractionMode` から、常に return する `openInlineInsert` と、開いたフォームを閉じる `useEffect` を外す。「常に no-op」「マウント時に閉じる」のテストは、開けることのテストに替える。
- [ ] `TodoListSortableItems` で `hasVisibleDescendant` と `canInsertItemBelow` を求める。フォームは `insertAfterId === item.id && canInsertBelow` のときだけ出す。`onHandleInlineAddAction(asFirstChild)` を呼ぶ。`canInsertBelow` を `SortableTodoListItem` → `TodoItemActionMenuDropdown` → `TodoItemActionMenuInsertButton` の `disabled` へ渡し、クラスは `ACTION_MENU_DISABLED_BUTTON_CLASS` にする。
- [ ] 実物の画面のテスト: カテゴリ違いと完了済みが混ざったリストで、「下に追加」から題名を入れて追加すると、画面で対象のすぐ下に出て保存される。親（子が見えている）・折りたたんだ親・完了済みのボタンの無効・再クリックで閉じる・別のアイテムへの切り替え・キャンセル・開いている間に対象を完了にするとフォームが消えることも確かめる。
- [ ] E2E に「下に追加で、選んだ項目のすぐ下に入る」を足す。

## Task 6: 文書

**Files:** 変更 `tools/README.md`・`e2e/README.md`・`docs/03-testing/test-coverage-map.md`・`docs/03-testing/test-matrix.md`・`docs/04-reference/features.md`・`docs/02-development/architecture.md`

- [ ] 設計書 6 節のとおりに直す。todo-lists-13 は「あり」にし、件数の合計を合わせる。18-8 の「CI の UTC 実行は家計簿だけ」を直す。`features.md` の「＋ボタン」を、今の操作（項目メニューの「下に追加」。完了済みの先頭の項目では押せない）に合わせる。`architecture.md` 2-5 に、日記も日本時間であることと、過去の記録を付け替えないことを書く。
- [ ] 参照先の行番号の確認スクリプト（作業用）で、対応表のずれが無いことを確かめる。

## Task 7: 全体の検証

- [ ] 互いに独立なものを同時に動かす: 全テスト、型検査（本体・functions）、lint、`test:tools`、`tailwind:scan`、`test:jst-boundary`。続けてビルド、`verify:sw-precache`、`verify:csp-nonce`。
- [ ] E2E の `todo-list`・`settings-persistence`・`menu-navigation` を手元の Edge で動かす。
- [ ] 画面で、OS がダークのときにテーマをライトへ替えて背景が明るくなることを確かめる。
