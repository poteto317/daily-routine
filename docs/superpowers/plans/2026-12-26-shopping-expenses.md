# 買い物と家計簿の連携 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 購入記録を購入日に一度だけ計上し、レシートの前後どちらからでも同じ会計をまとめる。

**Architecture:** 家計簿内に購入 ID、購入日と割当額を保持する。両フォームで候補抽出と確定ルールを共有する。購入保存は既存の利用者別ストレージと復元バッチを使い、レシート確認は家計簿だけを書き換える。

**Tech Stack:** Next.js 16.5.1、React、TypeScript、Jest、Testing Library、Playwright。追加依存なし。

**Spec:** [購入記録と家計簿の連携設計](../specs/2026-12-26-shopping-expenses-design.md)

## Global Constraints

- 既存データは任意フィールド追加のみ。移行・自動遡及・Todo更新・外部送信の追加なし。日付は日本時間の購入日、実績は安全な整数円。既存の手入力支出を理由なく拒否しない。
- 買い物とレシートの文言は日本語の辞書に置く。知見 L-002、036、470、474、476、537、571、575、659、7530、7668、7832、7880、8371、528、671 を適用する。
- 以下のパスは指定の機能フォルダ相対。各項目の単位で対応テストを含め、コミットは dev-flow-kit のレビュー後に行う。

## Review Focus

- 部分割当後の総額一致でも自動で追加しない。再撮影では既存の割当を保つ。
- 同じ額の別の支出に入れ替わったら同じ件数でも再選択させる。
- 家計簿で金額・日付を変更した単独支出は購入の取り消しで消さない。
- 家計簿の保存失敗後に、繰り返し予定だけが進まない。
- 旧購入・片側だけの復元・削除済み支出を、訂正で新しい支出にしない。

### Task 1 支出の登録元と訂正

`src/types/routine/budget.ts` と `src/features/budget/{storageExpenses.ts,expenseLinks.ts,__tests__/storageExpenses.test.ts}`。以降の家計簿処理は `src/features/budget` 配下。

- [x] 「単独支出の直接編集」で `expect(changed.origin).toBe("manual")` と `expect(changed.purchaseLinks).toBeUndefined()`、レシート合計訂正では `expect(changed.purchaseLinks).toEqual(links)`、日付変更では関連解除を検査する。
- [x] `npm test -- --runInBand storageExpenses.test` で登録元の不足を確認する。
- [x] `Expense.origin?: "shopping" | "receipt" | "manual"` と `purchaseLinks?: { purchaseId: string; date: string; amount: number }[]` を追加。`createExpense(input: ExpensePayload, origin: NonNullable<Expense["origin"]>): Expense` に日時・ID生成を集約し、手入力の印と訂正規則を適用する。
- [x] 同じテストを通し、既存の時刻・カテゴリ・月またぎを確認する。
- [x] 「支出の登録元を保存し、直接編集した会計を保護する」にまとめる。

### Task 2 日付ごとの照合と再確認

`storageData.ts`、`checkout/{matching.ts,snapshot.ts,categories.ts,__tests__/matching.test.ts,__tests__/snapshot.test.ts}`。入力は手順1の支出。

- [x] 単独200円・同額2件・使用済みのレシート・旧支出・別日の各組で `expect(matches.suggested).toEqual(["milk"])`、`expect(ambiguous.suggested).toBeNull()`、`expect(empty.suggested).toEqual([])` を検査する。破損・読取失敗・ID重複・候補差し替え・既存会計（レシートと登録元不明）2件の同時選択で確定できないテストを追加する。
- [x] `npm test -- --runInBand budget/checkout` で未実装の失敗を確認する。
- [x] `readCheckoutBudget(): BudgetData | null`、`expensesOn(data: BudgetData, date: string): Expense[]`、`confirmedBudget(review: ExpenseReview, data: BudgetData | null): BudgetData` を実装。確認した日付と支出を新しい値と照合し、不一致は中断する。`ExpenseReview` は `{date:string, day:Expense[], ids:string[]}`。
- [x] `matchExpenses(mode: "purchase" | "receipt", day: Expense[], amount: number)` は候補と推奨 ID 列を返す。`selectedExpenses(mode, review, amount): Expense[]` は同じ規則で ID・個数を検証する。単独の買い物はレシート時のみ、割当がない同額1件だけを購入時に自動選択する。既存の小数支出等は保持して照合対象から外し、安全な整数円だけを BigInt に変換して差額を計算する。1200.5円を含む支出も試す。
- [x] 同テストを通し「購入とレシートの照合候補を特定し、保存前に再検証する」にまとめる。

### Task 3 レシートによる合算

`checkout/{receiptExpense.ts,replaceExpenses.ts,__tests__/receiptExpense.test.ts}`。入力は手順1、2の型。

- [x] 「200円と300円を800円に合算」で `expect(rows.map(e => e.amount)).toEqual([800])` と `expect(rows[0].purchaseLinks).toHaveLength(2)`。既存会計1件と単独購入を選択順によらずまとめて既存ID・作成時刻を維持すること、再撮影・追加取り込み・別会計・値引き・未分類・他月保持を検査する。
- [x] `npm test -- --runInBand receiptExpense.test` の失敗を確認する。
- [x] `applyReceipt(data: BudgetData, payment: ExpensePayload, review: ExpenseReview): BudgetData` を実装。既存会計または最初の単独購入を土台にし、選んだ明細だけをまとめる。
- [x] 同テストを通し「選択した購入をレシートの支払合計にまとめる」にする。

### Task 4 購入と家計簿の一括保存

`src/features/shopping/{types.ts,validation.ts,storage.ts,purchaseExpense.ts,__tests__/purchaseExpense.test.ts}`。手順1、2の支出と確認値を使う。

- [x] 「未入力を訂正」で `expect(getMonthlyTotalExpense(month)).toBe(200)`、「旧購入」「手動削除」で支出不変を検査。レシート内の購入訂正では割当額、空欄・0円・取消では該当リンクだけが外れ、他の関連・合計・カテゴリが維持されて残額が変わることを検査。通常の訂正・0円・再入力・別会計・単独取消・利用者とカテゴリ変更・片側復元も固定する。
- [x] 「家計簿だけ書き込み失敗」で `expect(readShoppingItems()).toEqual(before)` と `expect(getLocalChangeGeneration()).toBe(generation)` を検査し、逆方向・復旧不能・更新通知失敗も試す。
- [x] `npm test -- --runInBand purchaseExpense.test` で反映されないことを確かめる。
- [x] `Purchase.budget?: "pending" | "posted"` を追加。`ShoppingChange` の更新に `payment?: PurchasePayment`（購入 ID と金額待ち、照合済みの新規支出または既存連携の変更を区別する型） を持たせる。`preparePurchaseExpense(original: ShoppingItem, next: ShoppingItem, payment: PurchasePayment, data: BudgetData | null, categories: BudgetCategory[])` で保存直前に購入前後と支出を照合し、更新した品目と変更があれば家計簿を返す。正の金額の初回計上は選択済みの review と任意カテゴリが必要。金額待ちは照合不要。訂正・取消は元の購入 ID を当日の支出と再検証する。旧購入に対しては支出を作らない。
- [x] `commitShopping(uid, change)` で2本の書き込みを `withSyncBatch(fn, "restore")` に閉じる。両キーの利用者別の生値を控えて通知なしで保存し、失敗時は復旧を照合する。完了後のみ markLocalDataChanged と購読先への通知を実行する。
- [x] 同テストを通し「購入の記録・訂正・取り消しを支出と一緒に保存する」にする。

### Task 5 共通の会計候補選択

`budgetExpenseListSort.ts`、`checkout/{useExpenseMatch.ts,ExpenseMatches.tsx,__tests__/ExpenseMatches.test.tsx}` と `locales/ja.json`。

- [x] 「自動選択を別会計に変える」で `expect(review.ids).toEqual([])` と「複数の購入をまとめる」で `expect(review.ids).toEqual(["milk","bread"])` を検査。既存会計2件の同時選択禁止、部分割当、差額表示、入力し直しと未決時の確定禁止も調べる。
- [x] `npm test -- --runInBand ExpenseMatches.test` で未実装を確認する。
- [x] `useExpenseMatch(mode, date: string, amount: number | null)` が手順2の照合・選択と `review: ExpenseReview | null` を管理する。`ExpenseMatches` はフックの戻り値とカテゴリ一覧から識別情報、選択と別会計、差額を表示する。品名を買い物の履歴から読み、消えているときも会計を区別できるようにする。
- [x] 同テストを通し「同日の支出候補を表示し、別会計や複数の購入を選べるようにする」にする。

### Task 6 レシートの確認画面と一覧

`receipt/{BudgetReceipt.tsx,ReceiptConfirmation.tsx,receiptDraft.ts,useReceiptScan.ts,saveReceiptExpense.ts,__tests__/BudgetReceipt.test.tsx,__tests__/saveReceiptExpense.test.ts}`、`components/BudgetExpenseRow.tsx`、`locales/ja.json`。

- [x] 「撮影前の支出が1件だけ残る」で `expect(expenses()).toHaveLength(1)` と `expect(expenses()[0].categoryId).toBe("cat-lunch")`、保存前の変更・二度押し・保存失敗・再撮影・カテゴリ削除を検証する。
- [x] `npm test -- --runInBand budget/receipt` で追加登録の失敗を確認する。
- [x] `saveReceiptExpense(payment, categories, isCurrent, review: ExpenseReview)` で利用者とカテゴリを再確認し手順2、3の結果だけを保存。手順5を組み込み、変更競合時は確認をやり直せるようにする。家計簿に登録元と購入の件数を示す。
- [x] 同テストを通し「レシートの確定前に同日の購入を確認し家計簿に反映する」にする。

### Task 7 購入画面の連携と実機相当の確認

`src/features/budget/receipt/__tests__/shoppingReceipt.test.tsx`、`src/features/shopping/{PurchaseForm.tsx,PurchaseBudget.tsx,ShoppingOperation.tsx,locales/ja.json,__tests__/ShoppingPage.test.tsx,__tests__/forms.test.tsx}`、`e2e/shopping-list.spec.ts`、`src/features/{settings/__tests__/shoppingTransfer.test.ts,sync/__tests__/shoppingSync.test.ts}`。

- [x] 購入後の再読込、訂正、取り消しと後入力、レシート先行、カテゴリ変更、別会計を実画面から検査。`expect(getMonthlyExpenses(month)).toHaveLength(1)` と合計、ID、カテゴリを確認する。品目の削除前に履歴は消えて家計簿は残る旨を表示し、削除後に支出が残ることを検査。同期・JSON往復で `expect(restored).toEqual(original)`、見送り・予定価格は家計簿不変。
- [x] `npm test -- --runInBand shopping` で画面の未接続を確認する。
- [x] 購入・訂正・取り消しから手順4の更新を渡す。支出への影響、手順5の選択、新規支出の任意カテゴリ、登録後の結果を表示。空欄・0円の新規は金額待ちとし、旧購入は連携しない。
- [x] 同テストと `npm run test:e2e -- shopping-list --workers=1` を通し「購入時にカテゴリとまとめる会計を選べるようにする」にする。

### Task 8 操作説明と回帰確認

- [x] `src/features/test-matrix/__tests__/detailedTestCases.test.ts` で `expect(ids).toContain("28-6")`、`npm test -- --runInBand detailedTestCases` で欠落を確認する。
- [x] `src/features/test-matrix/{initialData.ts,detailed-test-cases/group-28.ts}`、`docs/03-testing/test-matrix.md`、`docs/04-reference/features.md` に購入・レシート両順の例、旧購入と手動変更時の制限を記載する。
- [x] 同テストと `npm run verify`、`npm run verify:icons`、循環依存チェック、全E2Eを実行して失敗0件を確認。320px幅と明暗テーマで操作し「買い物と家計簿の連携手順と確認項目を更新する」にする。

## 実装後の公開手順

レビュー後に1本のPRでマージし、カードのDoneを確認する。自動反映されなければ最新mainを本番に公開し、個人支出を残さず画面を確認する。
