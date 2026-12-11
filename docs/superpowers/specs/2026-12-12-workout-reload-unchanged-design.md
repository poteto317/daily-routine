# 運動記録の再読込で内容が変わらない場合に再描画しない設計

- 対象カード: スクラムかんばん #60「全期間の履歴を 1 キーに載せ、操作のたびに全件を読み書きしている」
- 作成日: 2026-12-12
- 基準コミット: main 8e1cf0bd

## 背景

運動記録の保存キー `workout-records`（`src/features/workout-tracker/storageKeys.ts`）は、日付をキーにした 1 つのオブジェクトで、全期間の記録を持つ。同期は `workoutSyncData` が収集する。

`useWorkoutTrackerDataState`（`src/features/workout-tracker/page/useWorkoutTrackerDataState.ts`）は、保存イベント（`subscribeWorkoutStorage`）のたびに `reload` を呼び、`getAllWorkoutRecords()` と `getWorkoutExercises()` の結果を `setRecords` / `setExercises` に渡している。どちらも毎回新しい配列を返すため、内容が変わっていなくても React は再描画する。

カードの改善案 (b) は「運動記録の再読込は、内容が同じなら前の配列を返す（予算側 `useBudgetAllowanceState` と同じ考え方）」である。

## 決めたこと

1. **保存形式は変えない。** `workout-records` を月単位などのキーに分割する案（カードの改善案 (a)）は、既存データの移行と、同期データ（`workoutSyncData`）の互換が要る。今回は扱わず、別のカードに切り出す。
2. **統計ページも今回は変えない。** 統計が読む日次履歴（`daily-history`、`src/features/routine/storageHistoryQuery.ts`）の分割・読み取り量の削減も、理由は 1 と同じく別のカードに切り出す。
3. **目的は再描画を減らすことに限る。** `reload` の中で全件を読み、ソートする処理（`getAllWorkoutRecords`）は残る。カードの「全件を読み書きしている」問題は、この変更では解消しない。
4. **比較は `setRecords` / `setExercises` の更新関数の中で行う。** 直前の state を受け取り、内容が同じなら直前の参照を返す。`reload` は従来どおり `useCallback(..., [])` のまま（依存配列は空。クロージャの古い値を読まない）。
5. **比較の方法は `JSON.stringify` の一致。** 予算側（`useBudgetAllowanceState` の `areIncomeItemsEqual`）はフィールドを列挙して比べる。運動記録は種目・セット・距離・時間などフィールドが多く、列挙は新しいフィールドの追加で比較から黙って漏れやすい。そのため全体の文字列で比べる。順序に依存する点は安全側で、同期で取り込んだデータの順序が違うと「変わった」と判定され、再描画が 1 回余分に起きるだけである。
6. **`getAllWorkoutRecords` / `getWorkoutExercises` と保存関数は変えない。** 比較は `reload` が読んだ結果に対してだけ行う。

## 変更点

- `src/features/workout-tracker/page/useWorkoutTrackerDataState.ts`
  - `reload` で読んだ `records` と `exercises` を、`setRecords` / `setExercises` の更新関数の中で直前の値と比べ、同じなら直前の参照を返す。
  - 初期値は従来どおり。

## テスト

既存のテストファイル `src/features/workout-tracker/__tests__/useWorkoutTrackerDataState.test.tsx` に追記する（新規ファイルは作らない）。既にある「reload で最新の記録を再取得する」「reload は同じ関数参照を保つ」「購読解除後は再読込しない」とは重複させない。追加するのは次のテスト。

- **モックは呼び出しごとに新しい配列とオブジェクトを返す**（例: `mockImplementation(() => [{ ...record }])`）。既存の `mockReturnValue([record])` は毎回同じ参照を返すため、参照が変わらないことの検証が偽の緑になる。
- 保存内容が変わらないまま `reload` を呼ぶと、`records` と `exercises` の参照が変わらない（`Object.is` で同一）。実装前にこのテストが RED になることを確かめてから実装する。
- 保存内容が変わったあと `reload` を呼ぶと、新しい内容が反映され、参照が変わる。
- 保存イベント（`subscribeWorkoutStorage`）を発火したときも、内容が同じなら参照が変わらない。

## 完了条件

- 追加したテストと既存のテストがすべて通る。
- 検証コマンド（`npm run lint`、`npm run typecheck`、`npm test`）が通る。

## 非対象

- `workout-records` の分割（カードの改善案 (a)）。移行と同期互換の判断が要るため、別のカードにする。
- 統計ページの日次履歴（`daily-history`）の読み取り量の削減。同じく別のカードにする。
- `getStorageItem` のキャッシュ。呼び出し元（`saveDailyHistory` など）が返り値を in-place で変更するため、同じ参照を返すと未保存の変更が残る。
