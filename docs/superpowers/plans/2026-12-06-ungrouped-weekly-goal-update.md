# 週間目標更新の回帰テスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**目的** グループ未所属のルーティンの週間目標更新と、CRUD フックから状態更新への接続を固定する。

**設計書** [グループ未所属のルーティンの週間目標更新テスト](../specs/2026-12-06-ungrouped-weekly-goal-update-design.md)

**注意する知見** L-060、L-616、L-1815。モックの呼び出しに加えて結果を確認し、誤った対象や曜日でも同じ結果になるデータを避ける。変異の確認では対象テストファイルを実行し、失敗したテスト名を確認する。

## 週間目標の更新範囲

- [x] `src/features/routine/hooks/__tests__/routineCrudActions.test.ts` に、既存の `makeRoutine` で `groupId` のキーを持たない r1 と r2 を用意したケースを追加する。r1 に週間目標を設定して目標と固定の更新日時を照合する。r2 は同じ参照で、変更前から持つ別の目標と固定の更新日時を保つことを確認する。
- [x] 前のケースと同じ条件のグループ未所属の r1 と r2 を用意し、存在しない ID で更新する。固定した入力の内容、件数、順序、各要素の参照が維持されることを確認する。
- [x] 既存のグループ内伝播テストも含めて実行する。変異チェックとして `target?.groupId && routine.groupId === target.groupId` を一時的に `routine.groupId === target?.groupId` に変え、追加ケースが失敗することを確認して元に戻す。変異中に二つの新規ケースがアサーションで失敗することを確認する。

## CRUD フックの接続

- [x] `src/features/routine/hooks/__tests__/useRoutineCrudMutationActions.test.ts` に、型付きの `jest.requireActual` で実物の `useRoutineCrudMutations` を取得する describe を追加する。既存 describe のモックはそのまま使う。
- [x] 操作ごとに新しい `runAndSync` のモックを作り、呼び出しを1回と確認し、受け取ったコールバックを既存状態へ適用する。バッチ追加は既存と作成された曜日ごとの要素、グループ削除は指定グループの消失と別グループの保持、曜日差し替えは対象曜日の消失と対象外の保持、追加したタイトルと曜日を検査する。差し替えの削除対象と追加データには異なる曜日を指定し、引数の取り違えを検出する。時刻や UUID の具体値は期待値に使わない。
- [x] 対象の 2 スイートと `npm run verify` を実行する。週間目標更新とフック接続のテストは別の責務としてコミットし、設計書とプランの記録は独立してコミットする。

## カバレッジの確認

```sh
coverage_dir=$(mktemp -d)
npm test -- --runInBand --runTestsByPath \
  src/features/routine/hooks/__tests__/routineCrudActions.test.ts \
  src/features/routine/hooks/__tests__/useRoutineCrudMutationActions.test.ts \
  --coverage --coverageReporters=json --coverageDirectory="$coverage_dir" \
  --collectCoverageFrom=src/features/routine/hooks/routineCrudActions.ts \
  --collectCoverageFrom=src/features/routine/hooks/useRoutineCrudMutations.ts
```

`$coverage_dir/coverage-final.json` で、対象ファイルの `branchMap` の分岐位置と同じ ID の `b` の実行数を照合する。グループ条件を満たして更新する経路、短絡して対象外を返す経路がいずれも実行されていることを確認する。
