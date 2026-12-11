# 予算ページ段階結果型 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 支出の追加 draft（amount/categoryId）と編集 `editingExpense` をオブジェクト化し、Page→List→EditForm / ExpenseForm から flat フィールドを消して、1 フィールド追加時の変更ファイル数を減らす。

**Architecture:** hooks 内部は既存の個別 `useState` を維持しつつ、page 境界で `expenseDraft` / `editingExpense` に束ねる。`expenseDate` は月状態所有のまま page Result / view に残す。view（`BudgetPageViewState`）と actions（`BudgetPageActions`）を分けて `BudgetPage` が子へ小さな Props だけ渡す。identity pass-through の edit/input Result ファイルはオブジェクト化に合わせて統合または削除する。

**Tech Stack:** TypeScript, React, Jest

**Spec:** `docs/superpowers/specs/2026-12-12-budget-page-staged-result-types-design.md`

## Global Constraints

- `cancelEditExpense` は id のみ null（amount/date/categoryId は残す）
- フィールド更新はマージ（他キーを消さない）
- `expenseDate` を draft に入れない（所有者は `useBudgetMonthState`。`handleExpenseDateChange` は inputHandlers のラッパ）
- page Result から消す flat は **amount/category と editing の flat のみ**。`expenseDate` は残す
- オブジェクト props は必須
- 月ナビ・収入・永続 Expense 型は非対象
- 検証: `npm run verify:fast`

**Before 計測（確定）:** `src/features/budget` 配下

| 識別子 | ファイル数 |
| --- | --- |
| `editingExpenseAmount` | **27** → after **1**（page result が flat を持たない回帰テストのみ） |
| `expenseAmount` | **35** → after **9**（`BudgetViewState` 初期値とそのテストなど。Page/components 境界には無し） |

---

### Task 1: 型と編集契約テスト

**Files:**
- Create: `src/features/budget/expenseFormModels.ts`（`ExpenseFormDraft`, `EditingExpense` + `startEditingExpense` / `patchEditingExpense` / `cancelEditingExpense` 純関数）
- Create: `src/features/budget/__tests__/editingExpenseState.test.ts`
- 後続 Task 2 で `useBudgetExpenseEditState.ts` がこれらの純関数を使う

- [ ] **Step 1: モデルと純関数を追加**

```ts
export type ExpenseFormDraft = { amount: string; categoryId: string };
export type EditingExpense = {
  id: string | null;
  amount: string;
  date: string;
  categoryId: string;
};
// startEditingExpense(expense) → 4 同時
// patchEditingExpense(prev, patch) → マージ
// cancelEditingExpense(prev) → id のみ null
```

- [ ] **Step 2: 3 経路のテスト** — `patch` に `date: undefined` を渡しても `date` が残る（L-454）。`cancel` 後も amount/date/categoryId が残る（L-403）。緑になるまで直す
- [ ] **Step 3: Commit** — `feat(budget): 支出draft/編集オブジェクトの型と契約テスト`

---

### Task 2: 編集 state をオブジェクト化し Result を削減

**Files:**
- Modify: `useBudgetExpenseEditState.ts`（純関数を使用、戻りを `editingExpense` 中心に）
- Delete or fold: `budgetExpenseEditStateResult.ts`（identity pass-through をやめ、hook が直接オブジェクトを返すか薄い wrapper 1 つに統合）
- Modify: `useBudgetPageState.ts` など edit result 参照

- [ ] **Step 1: hook を更新し flat 戻りをやめる。個別 useState のまま純関数結果を書き戻すとき、`undefined` のキーは対応 setter を呼ばない**
- [ ] **Step 2: pass-through Result ファイルを削除または統合**
- [ ] **Step 3: テスト緑**
- [ ] **Step 4: Commit** — `refactor(budget): 編集支出を editingExpense に束ね Result を削る`

---

### Task 3: 追加 draft をオブジェクト化（date 除外）

**Files:**
- Modify: `useBudgetPageInputState.ts`, `budgetPageInputHandlers.ts`
- Modify: `useBudgetPageFormState.ts`, `useBudgetPageFormActions.ts`, `budgetPageFormStateResult.ts`（あれば）
- Modify: `budgetViewStateActions.ts`（`BudgetViewState` の amount/category と `expenseDate` 同居。date は draft に移さず月 state のまま）
- Modify: `budgetPageStateActions.ts`（参照があれば）
- Delete or fold: `budgetPageInputStateResult.ts`（flat を外す。残すなら `expenseDraft` のみ）
- `expenseDate` / `handleExpenseDateChange` は **page Result** に残す（input Result には date を載せない）

- [ ] **Step 1: `expenseDraft` を返し、input 経路の flat amount/categoryId を削除。`BudgetViewState` の date は触らない**
- [ ] **Step 2: close は amount/categoryId のみクリア**
- [ ] **Step 3: formState / formActions / viewState を更新してテスト緑**
- [ ] **Step 4: Commit** — `refactor(budget): 追加フォーム入力を expenseDraft に束ねる`

---

### Task 4: Page Result・コンポーネント・Stories

**Files:**
- Modify: `budgetPageStateResult.ts`, `useBudgetPageState.ts`, `BudgetPage.tsx`
- Modify: `budgetPageActionBindings.ts`, `useBudgetPageActionHandlers.ts`, `useBudgetExpenseActions.ts`, `budgetMutationActions.ts`, `budgetPageStateLogic.ts`, `stateActions.ts`（保存が draft/editing を読む）
- Modify: `components/BudgetExpenseList.tsx`, `BudgetExpenseListItem.tsx`, `BudgetExpenseEditForm.tsx`, `BudgetExpenseForm.tsx`
- Modify: Stories（`BudgetExpenseForm.stories.tsx`, `BudgetExpenseList.stories.tsx` があれば）
- Modify: 既存テスト `useBudgetPageState.test.tsx`, `BudgetPage.test.tsx`, `BudgetExpenseForm.test.tsx`, `BudgetExpenseEditForm.test.tsx`（付け替えだけで緑にせず、オブジェクト経路を通す）
- Create: 組み立てテスト（Page→List→EditForm と Page→`BudgetExpenseForm`）

- [ ] **Step 1: page Result が必須の `expenseDraft` / `editingExpense` / `expenseDate` を含み、amount/category と editing の flat を返さない。mutation もオブジェクトから読む**
- [ ] **Step 2: List / ListItem / EditForm / ExpenseForm の props をオブジェクト必須に**
- [ ] **Step 3: 組み立て** — 省略したソースの typecheck 失敗（または `@ts-expect-error`）。別値は draft と editing で違う sentinel を Page から leaf まで `toBe` で固定（L-060）。Stories・既存テスト更新・緑
- [ ] **Step 4: Commit** — `refactor(budget): Pageと支出フォームからflat支出フィールドを除去`

---

### Task 5: view / actions 分割

**Files:**
- Create or Modify: `BudgetPageViewState` / `BudgetPageActions` 型  
  - **view**: 月・メトリクス・一覧・フォーム開閉・`expenseDraft`・`editingExpense`・`expenseDate` など読み取り全部（ハンドラ以外を Result に残さない）  
  - **actions**: ハンドラのみ
- Modify: `budgetPageStateResult.ts` / `useBudgetPageState.ts`, `BudgetPage.tsx`

- [ ] **Step 1: 戻りを `{ view, actions }` にし、Page が分割して子へ渡す**
- [ ] **Step 2: テスト緑**
- [ ] **Step 3: Commit** — `refactor(budget): BudgetPage の view と actions を分ける`

---

### Task 6: 計測と検証

- [ ] **Step 1: after grep（同 2 識別子）を記録。Page/components から flat が消えていることと件数減を PR 用に書く**
- [ ] **Step 2: `npm run verify:fast`**
- [ ] **Step 3: Commit** — `docs(budget): 支出オブジェクト化の before/after 件数を記録`
