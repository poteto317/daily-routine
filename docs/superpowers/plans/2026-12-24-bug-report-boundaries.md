# 報告・問い合わせ処理の実装計画

[設計](../specs/2026-12-24-bug-report-boundaries-design.md) に沿って `firebase-functions/src/bugReport` 配下を変更する。各項目は関連テストとまとめて個別にコミットし、文書は別に記録する。

1. `issueText.ts` にメンション処理と切り詰めを置き、本文生成と送信で利用する。送信テストでタイトル200・本文10,000コードポイントの境界に絵文字があっても欠けないことを確認する。
2. 1の共通処理を使って `issueTitle.ts` を切り出す。`buildIssueContent.ts` の公開名を維持し、入力・説明・整形結果で前置、空白、メンションの処理順と説明の50文字制限を確認する。
3. `createScrumBoardItem.ts` でHTTP応答処理を共有し、標準のResponseで不正JSON、本文破棄、エラー文言、ログアウトを確認する。
4. `processBugReport.ts` で成功の保存と復旧を分離する。両方の書き込みが失敗した場合の最初の例外、番号・URL・時刻、起票回数を確認する。
5. `imageIntake/imageQuota.ts` に計算と上限判定を移す。予約と解放のテストでユーザー20枚・50MiB、全体1,000枚・2GiBの上限ちょうどと超過、過剰減算時の記録保持、ゼロ時の削除を確認する。

変更前に22スイート423件の成功を確認した。各項目で `npm test -- --runInBand firebase-functions/src/bugReport` を実行し、最後に `npm --prefix firebase-functions run build` と `npm run verify` を実行する。外部起票やデプロイは行わない。
