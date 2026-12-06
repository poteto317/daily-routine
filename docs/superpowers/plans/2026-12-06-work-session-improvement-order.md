# 作業記録の「改善」バッジ 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**設計書** [作業記録の「改善」バッジの比較順](../specs/2026-12-06-work-session-improvement-order-design.md)

**注意する知見** L-060、L-175、L-616、L-203。実物の読み取り順を通す。入力データを古い順で用意し、順序が逆でも通る期待値を避ける。既存のモックとテスト名を実際の契約に合わせる。

## 比較順とヘルパー

- [x] `src/features/work-tracker/__tests__/page.helpers.test.ts` を変更し、`storageData.getWorkSessionHistory` だけをモックする。型付きの履歴を古い順で返す。古い回 140 秒、日時が中間の別テンプレート 120 秒、新しい回 130 秒を作る。メタの改善フラグは古い回 false、新しい回 true。実物の `getSessionsByTemplateId` から新しい順に対象テンプレートだけが返ることも確認する。新しい回では気分・統計（件数 2、最短 130 秒）・新記録も確認する。
- [x] 補助関数のテストを、`as never` の配列から型付きの古い回・新しい回で作り直し、新しい順で渡す。短縮・同タイム・遅いを it.each にまとめ、今回が最も古い記録の場合と、今回の記録が履歴にない場合を別々の it にする。時間未設定の補完規則の期待値は維持する。
- [x] 判定変更前に Jest を実行し、影響する期待値が失敗することを確認する。次に `sessionHistoryMeta.ts` で履歴の引数名に新しい順であることを表し、対象 ID の次の配列位置を比較対象にする。対象 ID または比較対象がなければ false を返し、比較式自体は既存と同じにする。

## バッジの表示

- [x] `src/features/work-tracker/__tests__/WorkTrackerSessionHistoryItem.test.tsx` を追加する。履歴読み込みだけをモックし、実際のコンポーネントを描画する。古い回 140 秒、新しい回 130 秒では新記録だけ表示する。最古 120 秒、直前 140 秒、最新 130 秒では改善だけ表示する。一件だけの履歴ではどちらも表示しない。

## 検証

- [x] `npm test -- --runInBand --runTestsByPath src/features/work-tracker/__tests__/page.helpers.test.ts src/features/work-tracker/__tests__/WorkTrackerSessionHistoryItem.test.tsx --coverage --coverageReporters=text --collectCoverageFrom=src/features/work-tracker/page/sessionHistoryMeta.ts --collectCoverageFrom=src/features/work-tracker/page/components/WorkTrackerSessionHistoryItem.tsx` を実行し、比較とバッジ表示の該当行が実行されることを確認する。
- [x] 変異で確かめる。本番のファイルを scratch に控え、1 つずつ入れて、ファイル全体と `-t` の単独実行の両方で落ちることを確かめ、控えから書き戻して `cmp` で一致を確かめる（`git checkout`・`git stash` は使わない）。
  - `if (sessionIndex === -1) return false;` を消す → 「今回の記録が履歴になければ」が落ちる（先頭の記録と比べてしまう）
  - `if (!previousSession) return false;` を消し、`previousSession?.duration` にする → 「今回が最も古い記録で」が落ちる
  - `sessionIndex + 1` を `sessionIndex - 1` にする → 「新しい順の履歴で同じテンプレートの直前の回と比較する」、it.each の「今回は130秒なら改善あり」、「所要時間が未設定の場合」が落ちる
- [x] `npm run verify` を実行する。比較順の修正とそのヘルパーテストを同じコミットにまとめる。表示の回帰テストと設計・プランは別に記録する。
