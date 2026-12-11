# エージェント API の本体・履歴の全文読み書きを減らす設計

- 対象カード: スクラムかんばん #62
- 作成日: 2026-12-12
- 基準: main

## 背景

エージェント API は `users/{uid}` を毎回全文 `get` し、書き込みトランザクションでも全文を読む。履歴（`syncSnapshots`）は最新が API なら上書きするが、ペイロードは毎回本体相当の全文を `set` している。

## 用語

- **hot:** 最新スナップショットの `deviceId === "api"`。既存 API スナップショットを上書き更新する経路。
- **cold:** 最新がアプリ由来、またはスナップショットが無い。新規スナップショット作成＋ retention（現行）の経路。

## 決めたこと（推奨案を採用）

1. **読み取りは操作に必要なフィールドだけ部分取得する。**  
   - Admin SDK では `DocumentReference.get()` / `Transaction.get(docRef)` に mask は無い。**`db.getAll(ref, { fieldMask })` / `transaction.getAll(ref, { fieldMask })`（`ReadOptions.fieldMask`）** を使う。Query の `.select()` と混同しない。  
   - フィールド集合 = **読取依存キー ∪ 変更キー ∪ `lastModified`（書き込み時）**。変更キーだけではない。例: expenses は検証用に `budgetCategories`、workoutRecords は `workoutExercises`。  
   - 一覧（`readData`）と書き込みの両方で同じ表を使う。

2. **書き込みトランザクションの読み順を固定する。**  
   1. 既存どおり `syncSnapshots` を `orderBy uploadedAt desc` + `select("deviceId")` で読む。  
   2. 最新が API（hot）なら `transaction.getAll(userRef, { fieldMask: 操作フィールド })`。  
   3. cold なら `transaction.get(userRef)` で全文（復元用フルペイロードに必要）。  
   - hot の partial `current` を cold の `data: { ...current, ...changes }` に流用しない。

3. **hot の履歴は差分更新にする（L-7530 の二重書きを維持）。**  
   - 既存の「最新 API スナップショット上書き」は維持する。  
   - **親ドキュメントの `data.<key>` と `payload/main` の `data.<key>` の両方**を、`outcome.changes` の各キーについて FieldPath `update` する（親をメタだけにして payload だけ本文、は禁止）。  
   - `uploadedAt` / `updatedAt` / `deviceId` も更新する（現行メタと同じ）。  
   - `payload/main` 欠落時は **users の全文 current を基点**にフル `set` フォールバック（二重書き）。親 snapshot の薄い `data` は使わない。方針はこれ1つ。  

   - fake の `update` が点パス非対応なら、テスト用に点パスまたはネスト更新を足す。

4. **cold は現行どおり全文ペイロードの新規スナップショット + retention。** 差分専用履歴フォーマットは導入しない。

5. **契約の渡し方。**  
   - `operations` 近傍に **リソース単位**（操作の和集合）のフィールド表を置く。操作別の表は作らない。list / write 共通で使う。  
   - `executeOperation` が表を引き、`readData(uid, fields)` / `runWrite(uid, build, fields)`（または同等）へ渡す。`HandlerDeps` の型をそれに合わせる。

6. **計測と合格。**  
   - fixture: 大きな `journalHistory` 等を持つ user 相当 + todo 1 件更新。  
   - 測るもの: user 読取のシリアライズバイト（または選択フィールド数の代理）、hot 2 回目のスナップショット書き込みバイト。  
   - 合格: 変更前後を完了報告に数値で記録し、読取バイトと hot 書き込みバイトが減少していること。  
   - 振る舞い合格: cold でフルペイロード完全性、hot で無関係キーが **親 `data` と `payload/main` の両方**に残ること（テストで固定）。

7. **非対象:** アプリ側アップロード形、親 `data` と `payload/main` の二重書き廃止、#58 移行のやり直し。  
   - 知見: [L-7530](https://github.com/poteto317/dev-flow-kit/blob/main/lessons/review-lessons.md#l-7530) — hot 差分でも親 `data` を落とさない。

## フィールド表（読取キー ∪ 変更キー。書き込み時は + lastModified）

| リソース | 読取キー | 変更キー |
| --- | --- | --- |
| categories | budgetCategories | budgetCategories |
| incomeItems | budgetIncomeItems | budgetIncomeItems |
| expenseItems | budgetExpenseItems | budgetExpenseItems |
| expenses | budgetData, budgetCategories | budgetData |
| journalEntries | journalHistory | journalHistory |
| workoutExercises | workoutExercises | workoutExercises |
| workoutRecords | workoutRecordHistory, workoutExercises | workoutRecordHistory |
| todoLists | todoLists | todoLists |
| todoItems | todoLists, todoCategories | todoLists |
| todoCategories | todoCategories | todoCategories |

表は explore 結果と operations 読取に基づく。実装前に grep で再確認し、差分があれば設計表を先に直す。

## 変更点（想定）

- フィールド表モジュール
- `handlerDeps.ts` / `executeOperation.ts` / `firestoreDeps.ts` / `syncWriter.ts`
- `snapshotWriter.ts`（hot の FieldPath update）
- `adminSdk` から必要な `getAll` / `ReadOptions` 利用（FieldMask 型の再エクスポート前提にしない）
- `fakeFirestore`（fieldMask 付き getAll、点パス update）とテスト

## 完了条件

- 上の計測で読取・hot 書き込みバイトが減ったことを記録する
- cold フル完全性・hot 無関係キー保持のテストが通る
- 既存 agentApi / syncWriter / snapshotWriter テスト、lint、typecheck が通る

## リスク

- フィールド表の漏れ → outdated / 検証失敗。表と operations の契約テスト。
- hot/cold 取り違え → 復元欠損。deviceId 分岐テスト必須。
