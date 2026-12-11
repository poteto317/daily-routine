# 予算ページの状態・操作受け渡しを段階結果型に分ける設計

- 対象カード: スクラムかんばん #67
- 作成日: 2026-12-12
- 基準: main

## 背景

`budgetPageStateResult` は約 36 フィールドのフラット袋。支出の入力項目を 1 つ足すと、追加フォーム・編集フォーム双方で型・hooks・Result・Bindings・Page props・コンポーネントまで同名フィールドを横断更新する必要がある。現状 grep では `editingExpenseAmount` が **27 ファイル**、追加側 `\bexpenseAmount\b` が **35 ファイル**（いずれも値フィールドの参照。型 import のみではない）。どれか欠けると型エラーか、古い値が静かに残る。

## 未確認への回答（推奨）

| 未確認 | 結論 |
| --- | --- |
| カード記載の 27 は型のみ参照を含むか | **含まない。** `editingExpenseAmount` の 27 は値参照。before/after の件数は `expenseAmount`（追加）と `editingExpenseAmount`（編集）を別々に記録する。 |

## 決めたこと（推奨案を採用）

1. **編集中支出を 1 オブジェクトにまとめる。**  
   `editingExpense: { id: string | null; amount: string; date: string; categoryId: string }`（既存 state 名に合わせ実装で確定）。フラットな `editingExpenseAmount` 等は **Page / List / ListItem / EditForm** 境界から捨てる（`BudgetPage` → `BudgetExpenseList` → `BudgetExpenseListItem` → `BudgetExpenseEditForm` の全段）。  
   **更新契約（現行寿命を維持）:**  
   - `startEditExpense`: 4 フィールドを同時に置換する。  
   - フィールド更新: 変えるキーだけをマージ（`{ ...prev, amount }`）。`{ amount }` だけの set で他を消さない（L-454）。  
   - `cancelEditExpense`: **id のみ null**。amount / date / categoryId は残す（現行どおり。L-403）。  
   上記 3 経路のテストを必須にする。

2. **追加フォームの amount / categoryId を draft オブジェクトにまとめる。date は別所有者のまま。**  
   - `expenseDraft: { amount: string; categoryId: string }` は `useBudgetPageInputState` 系が所有。閉じるときは既存どおりこの 2 つだけ空（`closeExpenseInputForm`）。  
   - `expenseDate` は引き続き `useBudgetMonthState` が所有し、月移動の `applyMonthSnapshot` が `defaultExpenseDate` で上書きする。draft に date を入れない（リセット境界を変えない。月ナビ非対象と両立）。  
   - Page → `BudgetExpenseForm` には `{ draft: expenseDraft; date: expenseDate; ...handlers }` のように渡してよいが、内部 state の所有者は分けたまま。

3. **表示用状態と操作を分ける。**  
   - `BudgetPageViewState`: 月・メトリクス・一覧用データ・フォーム開閉など読み取り（支出 flat は含まない）  
   - `BudgetPageActions`: ハンドラのみ  
   Page は view / actions に分けて受け、子は小さな Props 型だけを取る。

4. **段階 Result の削減。**  
   支出フォーム経路（追加 draft・編集 editingExpense）の identity pass-through `*StateResult` / バラ bindings をオブジェクト単位に置き換えファイル数を減らす。月ナビ等は触らない。

5. **配線の単一入口。**  
   `useBudgetPageState` がオブジェクトを組み立てて返す。page 境界より外へ flat の支出 amount/category（編集は date も含む）を漏らさない。

6. **テスト。**  
   既存の予算ページ / 支出追加・編集テストで動作不変を固定。`expenseDraft` / `editingExpense` の shape に加え、**オブジェクト props は必須**（省略可にしない）。Page→List→EditForm および Page→`BudgetExpenseForm` の組み立てテストで、オブジェクトを外す・別値にすると失敗することを完了条件に含める（渡し漏れで古い値が残らないようにする。L-060）。

7. **完了条件の計測。**  
   before: `expenseAmount` 参照ファイル数（〜35）と `editingExpenseAmount` 参照ファイル数（〜27）を plan に固定。after: オブジェクト導入後に同名フラット識別子の参照が Page/components から消え、フィールド追加時の変更が draft/editing 定義・mutation・form leaf 中心に減ること。件数を PR に記録。

8. **非対象:** 永続 `Expense` 型のフィールド追加、ストレージ形式変更、収入側、UI 見た目、`expenseDate` の月状態からの引っ越し。

## 完了条件

- 既存の予算ページ動作がテストで固定されている。  
- 支出入力フィールド追加時に変更するファイル数が before より減り、追加/編集それぞれの件数を記録している。  
- `BudgetPage` / `BudgetExpenseList` / `BudgetExpenseListItem` / 支出フォームが flat の editing/draft amount・category（編集は date も）を直接受け取らない。
