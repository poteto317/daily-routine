# ルーティンフォームの送信テスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**設計書** [ルーティンフォームの送信テスト](../specs/2026-12-06-routine-form-submit-design.md)

**注意する知見** L-060、L-175、L-180、L-616。実物の処理を接続し、送信条件を一つずつ変え、変異で意図したアサーションが失敗することを確かめる。

## フックのテスト

- [x] `src/features/routine/components/__tests__/useRoutineFormSubmitHandler.test.tsx` を作る。型は `Parameters<typeof useRoutineFormSubmitHandler>[0]` を使い、`renderHook` に実物のフックと送信コールバックを渡す。ケースごとに送信コールバックとイベントを新規作成する。
- [x] 正常な入力を基準に、曜日なし、時間の重なり、週間目標 `"0"`、`"abc"`、`"8"` をそれぞれ検証する。すべて `preventDefault` は一度、`onSubmit` は 0 回で、無効な目標では妥当性も false になる。曜日なしでは `isSubmitDisabled` を確認する。
- [x] 時計を固定する。正常な入力では空欄の所要時間に設定値 45 分、通知に 12 分、週間目標に 3 回と固定時刻が設定され、`preventDefault` と `onSubmit` が一度だけ呼ばれることを、ペイロード全体と照合する。
- [x] 編集ケースでは目標 3 回を維持し、タイトルを変更する。既存の開始日時を固定した現在時刻と異なる値にし、編集したタイトルと既存の開始日時が同じペイロードに入ることを確認する。

## フォームの結合テスト

- [x] `src/features/routine/__tests__/RoutineForm.test.tsx` の既存のストレージモックを使い、`currentDayOfWeek={3}` で描画する。タイトルに「朝の運動」を入力し、「追加」ボタンを押して、タイトル、曜日 3、開始時刻 09:00、このケースだけ設定する既定の所要時間 37 分を含む値が一度渡ることを確認する。

## 検証

- [x] 開発キットの `scripts/git/mutation-test.sh --baseline --show-diff` で `if (isSubmitDisabled) return;` を一時的に外し、曜日なし・重なり・無効な週間目標の各ケースがアサーションで失敗することを確認し、元に戻す。
- [x] `npm test -- --runInBand --runTestsByPath src/features/routine/components/__tests__/useRoutineFormSubmitHandler.test.tsx src/features/routine/__tests__/RoutineForm.test.tsx --coverage --coverageReporters=text --collectCoverageFrom=src/features/routine/components/useRoutineFormSubmitHandler.ts` を実行する。テスト通過と対象行 46〜64 に未実行行が無いことを確認する。
- [x] `npm run verify` を実行する。フックの契約とフォームの接続を検証する変更をそれぞれコミットし、設計書とプランは独立して記録する。
