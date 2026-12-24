# カテゴリ操作の共通化 実装計画（#134）

目的は TypeScript の共通関数に両機能の同じ規則を集め、既存の呼び出しと型を維持すること。設計は [カテゴリ操作の共通化](../specs/2026-12-24-category-actions-design.md) を参照。

## 1. 配列操作

- [x] src/features/budget と src/features/todo-lists の各 `__tests__` 配下で budgetCategoryMutations.test.ts と todoCategoryMutations.test.ts に対象なしの新規配列、直接改名の空白維持を追加。変更前に npm test -- --runInBand CategoryMutations で基準を確認する。
- [x] src/lib/categoryMutations.ts に addCategory(categories, name, create)、renameCategory(categories, id, name)、removeCategory(categories, id) を作る。追加は正規化後だけ create を呼ぶ（L-836）。各機能の同名テストに対応する実装から委譲し、Todo の色は生成時に渡す。上記テストを再実行する。

## 2. 保存判定

- [x] 各機能の `__tests__` に実際の操作を通す CategoryPersistence.test.ts（機能名を小文字で前置）を追加。了承済みの対象なし削除の確認・保存各1回と戻り値の参照を固定。既存の空白・同名・改名対象なし・拒否・既定確認テストも変更前後で実行する（L-7520 正しさ）。
- [x] src/lib/categoryPersistence.ts に persistIfChanged(previous, next, persist) と改名・削除の保存関数を置き、各機能の budgetCategoryCrudPersistActions.ts と todoCategoryCrudPersistActions.ts から機能別操作を渡す。ConfirmDelete の公開を保つ。色と並べ替えは機能側に残す。
- [x] npm test -- --runInBand Category と npm run verify で検証。レビュー後に配列操作、保存判定（各テスト込み）、文書の順にコミットする。
