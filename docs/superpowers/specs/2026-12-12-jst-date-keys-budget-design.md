# 日付キーを JST に統一し予算のローカル算出を置き換える設計

- 対象カード: スクラムかんばん #69
- 作成日: 2026-12-12
- 基準: main

## 背景

architecture 2-5 は履歴キー（daily / weight / meal）と Cloud Functions を「JST 基準」と書く。実装は二系統: JST（`toJstDateKey` / `getTodayString` / `useJstTodayKey`）とローカル暦（予算の `toDateKey` / `useLocalTodayKey`、日次ジャーナルの `getTodayDateString`）。非 JST 端末では日付またぎで予算と Agent API（0 円ルールは既に JST）の「今日」がずれる。今回は**予算だけ**を JST に寄せる（ジャーナルは非対象）。完了条件は「予算のローカル今日経路が消え、Agent / 画面の今日判定が JST で一致」とする（規約全文が予算を既に含む、という前提にはしない）。

## 未確認への回答（推奨）

| 未確認 | 結論 |
| --- | --- |
| 予算の保存キーを JST に寄せるか | **新規書き込みと今日判定は JST に寄せる。** 既存 `Expense.date` の一括付け替えはしない（誤変換リスク）。過去1日ずれがあり得る旨はドキュメントに残す。厳密 remap は別カード。 |
| 表示用と保存用の名前分け | **分ける。** 保存・比較・「今」の今日キーは `toJstDateKey` / `getTodayString` / `useJstTodayKey`。月ナビの `currentDate`（ローカル暦の 1 日 `Date`）から取る年月は暦のまま（`getFullYear`/`getMonth`）。`toMonthKey(Date)` を丸ごと JST 化しない。 |

## 決めたこと（推奨案を採用）

1. **「今」の日付キーの正本は `jstDateTime.ts`。**  
   `useLocalTodayKey` は予算から廃止し `useJstTodayKey` / `getTodayString` に置き換え。`toDateKey(new Date())`（瞬間）は `toJstDateKey` / `getTodayString` に置き換え。  
   **禁止:** 暦 Date（`new Date(\`${key}T00:00:00\`)` や月ナビの 1 日）を `toJstDateKey` に渡してキー化する。jstDateTime も暦 Date の JST シフトを禁止している。キー同士の比較（文字列）にし、瞬間の今日だけを JST 関数で取る。

2. **予算の「今日」「未入力日」「デフォルト支出日」「メトリクス」「保存ペイロード」を JST キーで判定。**  
   置換対象:
   - `isBeforeToday` / `calculateBudgetMetrics`: `now: Date` 経由の暦 Date（`new Date(\`${todayKey}T00:00:00\`)`）をやめ、**JST 今日キー文字列**との比較に変える。呼び出し側（`BudgetExpenseForm` / `BudgetExpenseEditForm` / `useBudgetPageMetricsState`）の暦 Date 生成を消す。
   - `getDefaultExpenseDate` / `calculateUnenteredMonthDays` / `useBudgetMissingExpenseDates`
   - `isCurrentMonthDate`: ローカル `getFullYear`/`getMonth` のまま JST 化しない。当月判定は **閲覧月の `toMonthKey(currentDate)`（暦）** と **JST 今日キーの `YYYY-MM` プレフィックス**の文字列比較に変える（`toJstDateKey` に暦 Date を通さない）。
   - `buildExpensePayload` の `now = new Date()`（瞬間）→ 今日キーは `toJstDateKey` / `getTodayString` 可。保存時 0 円ルールも同じ JST 今日に揃える（通知だけ JST・保存がローカル、にしない）。
   - 初期月 `useBudgetPageInitialState` の `new Date()` と今月ボタン `createBudgetMonthNavigationDate` の `today = new Date()`: **JST 今日キーから `monthKeyToDate`（または同等）で月初 Date を作る**。その Date を再び `toJstDateKey` に渡さない。

3. **既存データ移行なし（今回）。**  
   一括書き換えはしない。新規書き込みと今日判定だけ JST。非 JST 端末の過去1日ずれは既知としてドキュメント明記。厳密移行は別カード。

4. **月キー `YYYY-MM`。**  
   「今」の年月（今日が属する月）だけ JST 今日キーから取る。月ナビの `currentDate` から出す表示月はローカル暦の年月日のまま（`shiftMonthToFirstDay` 等）。`toMonthKey` を関数ごと JST 委譲しない。

5. **テスト。**  
   - 固定の「UTC で JST 日付が前日/翌日になる瞬間」で、予算の今日判定・保存 0 円が JST と一致することを固定。  
   - `useLocalTodayKey` の予算参照が消えること。`useBudgetMissingExpenseDates` がローカル `toDateKey(new Date())` を使わないこと。  
   - `useBudgetMissingExpenseDates` は `useJstTodayKey`（または同等の購読フック）を使い、`"use no memo"` を外して `getTodayString()` 直書きで今日を初回固定しない。  
   - `reactCompilerToday.contract.test.ts` の予算3ファイルが要求するフック名を `useJstTodayKey` に更新。

6. **非対象:** 日次ジャーナルのローカル今日、SW / firebase-functions 内の重複 `toJstDateKey` の単一化、全履歴の一括 remap、表示カレンダーのロケール変更、`migrateDateKeys` への予算登録。

## 完了条件

予算の今日・未入力・デフォルト日付・0 円判定（画面・保存）が JST キーで行われ、ローカル専用の今日フックが予算から消えていること。初期月・今月ボタンが JST 月と一致すること。月ナビの暦 Date を JST シフトして壊していないこと。
