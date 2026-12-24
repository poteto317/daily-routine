# 未着手機能の実装計画

[設計](../specs/2026-12-24-feature-boundaries-design.md) に基づき、src/features 内の次の各項目をテストと同じコミットにまとめる。変更前の対象テストは160スイート972件。

1. weather/cache/core.ts から優先地点の保存・読込・削除を preferredLocation.ts に移し、従来の公開元で再公開。cacheCore で不正値の削除と警告を確認する。
2. 同じ core.ts から予報の選別を resolveCachedForecast.ts に抽出。キャッシュ読み出し時の時刻を渡し、JST 日跨ぎと近接判定、完全一致時だけの地名変更を確認する。
3. calendar/components/CalendarGrid.tsx の各日の情報を utils/calendarDay.ts に集約。今日のキーを引数にし、閏日・休日・完了数と再描画を検証。L-7619、L-7620 に従い UTC でも天気とカレンダーを検証する。
4. bug-report/hooks/useBugReportForm.ts で入力値を共有し、送信失敗の文言を submitErrorMessage.ts に分離。コードなし、通信失敗、画像付きの失敗、再入防止を確認する。
5. sync/sync/snapshotStore.ts の deleteSnapshotIn をバッチにも適用。snapshots.test.ts で整理と昇格時の本文・親の順とパスを検証する。
6. auth/storage.ts の開発用ユーザー生成を localAuthUser.ts に移し再公開。storage.test.ts で生成結果、購読と解除、環境条件を確認する。

全体で npm run verify、Chromium E2E、依存循環検査を行う。各コミットで関連テストを再実行する。
