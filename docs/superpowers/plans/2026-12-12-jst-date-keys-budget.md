# 日付キーを JST に統一し予算のローカル算出を置き換える 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 予算の「今日」判定・0 円ルール・未入力日・初期月/今月ボタンを JST キーに揃え、`useLocalTodayKey` と暦 Date 経由の今日比較を予算から消す（カード #69）。

**Architecture:** 瞬間の今日キーは `getTodayString` / `useJstTodayKey` / `toJstDateKey(new Date())` のみ。比較は YYYY-MM-DD 文字列同士。暦 Date（`T00:00:00`・月ナビ 1 日）を `toJstDateKey` に渡さない。当月判定は閲覧月の `toMonthKey(currentDate)` と JST 今日の `YYYY-MM` の文字列比較。既存 Expense.date の一括 remap はしない。

**Tech Stack:** TypeScript、Jest（`npm test -- <パス>`、`TZ=Asia/Tokyo` 付き）、`@/lib/storage/core` の JST ヘルパ、`@/hooks/useToday`

## Global Constraints

- 暦 Date を `toJstDateKey` に渡さない（jstDateTime の禁止事項）。
- `toMonthKey` / `shiftMonthToFirstDay` / `monthKeyToDate` の暦契約は維持（関数ごと JST 化しない）。
- ジャーナル・`migrateDateKeys` への予算登録は非対象。
- コミットはこのプランでは行わない（`/commit-ja` で行う）。
- テストは `npm test -- <パス>`（`npx jest` 直呼び禁止）。
- 作業ブランチ: `feat/jst-date-keys-budget`。

---

## File Structure

- Modify: `src/features/budget/utils/date.ts` — `isBeforeToday` / `getDefaultExpenseDate` / 当月判定を todayKey 文字列ベースへ。
- Modify: `src/features/budget/utils/expenseAmountRule.ts` — `now: Date` → `todayKey: string`。
- Modify: `src/features/budget/utils/metrics.ts` / `unenteredMonthDays.ts` — 同上。
- Modify: `src/features/budget/budgetPageStateLogic.ts` — `buildExpensePayload` の今日を JST キーへ。
- Modify: `src/features/budget/useBudgetPageMetricsState.ts` / `components/BudgetExpenseForm.tsx` / `BudgetExpenseEditForm.tsx` — `useJstTodayKey`、暦 Date 削除。
- Modify: `src/features/budget/useBudgetMissingExpenseDates.ts` — `useJstTodayKey`（`"use no memo"` 直の `toDateKey` をやめる）。
- Modify: `src/features/budget/useBudgetPageInitialState.ts` / `budgetViewStateActions.ts` — JST 今日キーから月初。
- Modify: 関連テスト + `src/__tests__/reactCompilerToday.contract.test.ts`。
- Modify or Delete: `src/hooks/useToday.ts` の `useLocalTodayKey`（呼び出しが 0 なら削除し hooks テストも更新）。

---

### Task 1: date / expenseAmountRule を todayKey 文字列 API に（失敗するテスト先）

**Files:**

- Modify: `src/features/budget/utils/date.ts`
- Modify: `src/features/budget/utils/expenseAmountRule.ts`
- Modify: `src/features/budget/__tests__/budgetHelpers-and-utils.test.ts`（および expenseAmountRule 関連）

**Interfaces:**

```ts
// date.ts — 変更後
export const isBeforeToday = (dateValue: string, todayKey: string): boolean =>
  dateValue < todayKey;

export const isSameMonthKey = (monthKey: string, todayKey: string): boolean =>
  monthKey === todayKey.slice(0, 7);

// 既存 isCurrentMonthDate(date, now) は isSameMonthKey(toMonthKey(date), todayKey) へ寄せるか、
// 呼び出しを置き換えて削除候補にする（暦 Date を now として渡す経路を残さない）。

export const getDefaultExpenseDate = (
  targetMonth: Date,
  todayKey: string = getTodayString(),
): string => {
  const monthKey = toMonthKey(targetMonth);
  if (isSameMonthKey(monthKey, todayKey)) return todayKey;
  return `${monthKey}-01`;
};
```

```ts
// expenseAmountRule.ts — 変更後
export const isExpenseAmountAllowedOnDate = (
  amount: number,
  date: string,
  todayKey: string,
): boolean => { /* ... */ };

export const isZeroAmountOnUnavailableDate = (
  amountText: string,
  date: string,
  todayKey: string,
): boolean => /* ... */;
```

- [ ] **Step 1: 失敗するテストを書く / 既存テストを todayKey 契約に更新して赤を確認**

Run: `npm test -- src/features/budget/__tests__/budgetHelpers-and-utils.test.ts src/features/budget/__tests__/expenseAmountRule.test.ts`

Expected: FAIL（API 未変更 or 期待がローカル表記のまま）

- [ ] **Step 2: `date.ts` / `expenseAmountRule.ts` を実装**

- [ ] **Step 3: テスト緑**

Run: `npm test -- src/features/budget/__tests__/budgetHelpers-and-utils.test.ts src/features/budget/__tests__/expenseAmountRule.test.ts`

Expected: PASS

---

### Task 2: metrics / unenteredMonthDays / buildExpensePayload

**Files:**

- Modify: `src/features/budget/utils/metrics.ts`
- Modify: `src/features/budget/utils/unenteredMonthDays.ts`
- Modify: `src/features/budget/budgetPageStateLogic.ts`
- Modify: 関連テスト（`budgetPageStateLogic.test.ts`、`budgetMetrics.test.ts`、`unenteredMonthDays.test.ts` 等）

**Interfaces:**

```ts
export const calculateBudgetMetrics = (
  currentDate: Date,
  monthBudget: number,
  expenses: readonly Expense[],
  todayKey: string = getTodayString(),
): BudgetMetrics => { /* toDateKey(now) / isCurrentMonthDate(..., now) をやめる */ };

export const calculateUnenteredMonthDays = (
  currentDate: Date,
  expenses: readonly Expense[],
  todayKey: string,
): number => { /* ... */ };

export const buildExpensePayload = (params: {
  draft: ExpenseFormDraft;
  expenseDate: string;
  todayKey?: string; // default getTodayString()
}): ExpensePayload | null => { /* now?: Date を廃止 */ };
```

- [ ] **Step 1: テストを todayKey 契約に更新（赤）**
- [ ] **Step 2: 実装**
- [ ] **Step 3: 緑**

Run: `npm test -- src/features/budget/__tests__/budgetPageStateLogic.test.ts src/features/budget/__tests__/budgetHelpers-and-utils.test.ts src/features/budget/__tests__/budgetMetrics.test.ts src/features/budget/__tests__/unenteredMonthDays.test.ts`

---

### Task 3: UI フック・フォームを useJstTodayKey へ / 暦 Date 削除

**Files:**

- Modify: `useBudgetPageMetricsState.ts` — `useJstTodayKey`、`calculateBudgetMetrics(..., todayKey)`（`new Date(\`${todayKey}T00:00:00\`)` 削除）
- Modify: `BudgetExpenseForm.tsx` / `BudgetExpenseEditForm.tsx` — 同上、`isZeroAmountOnUnavailableDate(..., todayKey)`
- Modify: `useBudgetMissingExpenseDates.ts` — `useJstTodayKey()`（本体の `"use no memo"` + `toDateKey(new Date())` をやめる）
- Modify: `BudgetExpenseForm.useToday.test.tsx` / `BudgetExpenseEditForm.useToday.test.tsx` — mock を `useJstTodayKey` に
- Modify: `useBudgetMissingExpenseDates` 関連テスト（あれば）
- Modify: `src/__tests__/reactCompilerToday.contract.test.ts` — budget 既存 3 箇所 + `useBudgetMissingExpenseDates` を `TODAY_TARGETS` に追加（`hookCall: "useJstTodayKey("`、`dependencies: ["todayKey"]`）。`useLocalTodayKey` エントリは呼び出し 0 なら削除

- [ ] **Step 1: テスト更新（赤）**
- [ ] **Step 2: 実装**
- [ ] **Step 3: 緑**

Run: `npm test -- src/features/budget/__tests__/BudgetExpenseForm.useToday.test.tsx src/features/budget/__tests__/BudgetExpenseEditForm.useToday.test.tsx src/features/budget/__tests__/useBudgetMissingExpenseDates.test.tsx src/__tests__/reactCompilerToday.contract.test.ts`

---

### Task 4: 初期月・今月ボタンを JST 今日キーから

**Files:**

- Modify: `budgetViewStateActions.ts` — `createBudgetMonthNavigationDate` の `today?: Date` をやめ、`todayKey?: string`（default `getTodayString()`）→ `monthKeyToDate(todayKey.slice(0,7))` で月初を返す（`direction: "current"`）。その Date を `toJstDateKey` に渡さない。
- Modify: `useBudgetPageInitialState.ts` — `monthKeyToDate(getTodayString().slice(0,7))`（またはヘルパ）で initialDate。`new Date()` 直をやめる。
- Modify: `budgetPageStateHelpers.ts` の `getDefaultExpenseDate(date)` 呼び出しに todayKey を渡す経路を確認。
- Modify: 関連テスト（`useBudgetPageInitialState.test.tsx` / `budgetViewStateActions.test.ts` / `budgetMonthActions.test.ts`）

- [ ] **Step 1: テスト更新（赤）**
- [ ] **Step 2: 実装**
- [ ] **Step 3: 緑**

Run: `npm test -- src/features/budget/__tests__/budgetViewStateActions.test.ts src/features/budget/__tests__/useBudgetPageInitialState.test.tsx src/features/budget/__tests__/budgetMonthActions.test.ts`

---

### Task 5: useLocalTodayKey 削除と全体検証（JST 境界含む）

**Files:**

- Modify/Delete: `src/hooks/useToday.ts` / `src/hooks/__tests__/useToday.test.ts`
- Modify: `reactCompilerToday.contract.test.ts`（残存エントリ掃除）
- Create or Modify: JST 境界テスト（UTC 瞬間でローカル日≠JST 日になるケース。`TZ=UTC` で実行）
- Modify: `docs/02-development/architecture.md`（2-5）— 予算の新規今日・保存は JST、既存 `Expense.date` は remap しない・非 JST 端末の過去1日ずれは既知、を追記

- [ ] **Step 1: フック削除 + テスト・契約エントリ更新**

- [ ] **Step 2: 削除後に grep（定義・参照が 0）**

Run: `rg 'useLocalTodayKey|toDateKey\(new Date' src/features/budget src/hooks src/__tests__`

Expected: マッチ 0

- [ ] **Step 3: 予算関連 + 契約テスト一式（通常 TZ=Asia/Tokyo）**

Run: `npm test -- src/features/budget src/hooks/__tests__/useToday.test.ts src/__tests__/reactCompilerToday.contract.test.ts`

Expected: PASS

- [ ] **Step 4: JST 境界（TZ=UTC）。ローカル日≠JST 日の瞬間で、(a) 今日判定・画面 0 円が `getTodayString` と一致、(b) `todayKey` 省略の `buildExpensePayload`（保存 0 円）も同じ JST 今日と一致することを固定。注入 `todayKey` だけの断言では保存既定がローカルのまま緑になるので不十分。**

Run: `TZ=UTC npm test -- <境界テストのパス>`（例: `src/features/budget/__tests__/jstTodayBoundary.test.ts`）

Expected: PASS（`TZ=Asia/Tokyo` だけでは旧実装も緑になるため、この Step を必須とする）

- [ ] **Step 5: architecture 2-5 に予算 JST / 既存 remap なしを追記**

- [ ] **Step 6: 型チェック**

Run: `npm run typecheck`（またはリポジトリ慣例のコマンド）

Expected: PASS（本変更起因のエラーなし）
