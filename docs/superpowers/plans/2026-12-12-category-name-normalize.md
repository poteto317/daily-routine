# Plan: カテゴリ名の正規化を共通モジュールへまとめる

設計: `docs/superpowers/specs/2026-12-12-category-name-normalize-design.md`

## Global Constraints

- 関数名 `normalizeCategoryName` と契約（trim、空なら null）を変えない。
- 実装は `src/lib/normalizeCategoryName.ts` の 1 か所。
- 呼び出しは `@/lib/normalizeCategoryName`。旧ファイルの再 export は残さない。
- テストは `src/lib/__tests__/normalizeCategoryName.test.ts` に 1 本化する。

## Step 1 — 移動先を作る

追加:

- `src/lib/normalizeCategoryName.ts`（現行と同じ実装。日本語 JSDoc を付ける）
- `src/lib/__tests__/normalizeCategoryName.test.ts`（todo 側の既存 2 ケースを移す）

## Step 2 — 呼び出しを差し替える

次の import を `@/lib/normalizeCategoryName` にする。

todo-lists:

- `TodoCategoryCreateForm.tsx`
- `todoCategoryCrudPersistActions.ts`
- `todoCategoryMutations.ts`

budget:

- `budgetAllowanceTransfer.ts`
- `useBudgetExpenseItemManagementPageState.ts`
- `useBudgetIncomeItemManagementPageState.ts`
- `budgetIncomeItemMutations.ts`
- `budgetExpenseItemMutations.ts`
- `components/BudgetCategoryCreateForm.tsx`
- `components/BudgetAllowanceItemForm.tsx`
- `budgetCategoryMutations.ts`
- `budgetCategoryCrudPersistActions.ts`
- `budgetIncomeItemCrudPersistActions.ts`
- `budgetExpenseItemCrudPersistActions.ts`

## Step 3 — 旧ファイルを消す

削除:

- `src/features/todo-lists/todoCategoryNameNormalization.ts`
- `src/features/todo-lists/__tests__/todoCategoryNameNormalization.test.ts`
- `src/features/budget/budgetCategoryNameNormalization.ts`
- `src/features/budget/__tests__/budgetCategoryNameNormalization.test.ts`

## Step 4 — 検証

リポジトリルートで:

```bash
cd /Users/mash/Desktop/daily-routine
rg "todoCategoryNameNormalization|budgetCategoryNameNormalization" src
# ヒット 0
rg "export const normalizeCategoryName" src
# src/lib/normalizeCategoryName.ts だけ
npm test -- src/lib/__tests__/normalizeCategoryName.test.ts --no-coverage
npm run lint
npm run typecheck
npm test -- --runInBand --no-coverage
```

## Step 5 — ドキュメント

設計・本プランは実装と別コミットにする。
