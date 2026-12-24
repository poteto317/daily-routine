# 更新確認と送信処理の実装計画

[設計](../specs/2026-12-24-update-and-delivery-design.md) の4項目を独立して実装し、対応テストと一緒にコミットする。変更前の関連テストは56スイート653件。

1. src/features/app-update/useAppUpdate.ts から checkAppVersion.ts に公開版の取得・自動更新判断を移す。フックから失効判定を渡す。useAppUpdate のテストで版変更、通知を閉じる操作、取得途中の操作、Strict Mode と購読解除を確認する（L-037、L-469）。
2. src/features/api-key/apiKeyService.ts から runKeyChange.ts に時間制限と再照会を移す。エラークラスの公開元を維持する。apiKeyService のテストで準備中と書込中の時間切れ、再照会での成功、権限拒否、再照会中の時間切れを検証する。
3. src/service-worker/custom-sw/checkAndSendNotifications.js の表示・記録を関数に切り出す。対応テストで JST の日跨ぎ、89.999秒と90秒、先頭の表示が保留中は次の通知が始まらないこと、失敗時の未記録と次の通知への継続を確認。UTC でも実行する。
4. firebase-functions/src/claude/claudeClient.ts に設定・中断オプションと応答型をまとめ、bugReport/draftIssueWithClaude.ts と workoutPhoto/identifyWithClaude.ts で利用。SDK のモックで再試行なし、45秒、要求間で異なる信号、通常版と beta の応答の選び方を確認する。

全体で npm run verify、Chromium E2E、依存循環、コミット別の関連テストを実行する。
