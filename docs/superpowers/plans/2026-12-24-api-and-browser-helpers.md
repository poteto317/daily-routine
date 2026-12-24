# API とブラウザ処理の実装計画

[設計](../specs/2026-12-24-api-and-browser-helpers-design.md) に沿い、各項目をテストと一緒にコミットする。変更前の関連テストは120スイート1,076件。

1. firebase-functions/src/agentApi/operations の groupedItems.ts に ID 検索・追加・置換をまとめ、journalStore、workoutRecordStore、expenseStore から利用する。重複 ID、入力不変、未一致と移動、空キーの扱いを確認する。
2. 同じ operations の todo/todoItemOperations.ts にリスト反映を集約する。todoItemOperations の作成・更新・削除と対象外リスト、時刻を確認する。
3. src/lib/storage/core-modules/storageItems.ts で文字列取得と JSON 復元を分け、core.user-storage で同名の個別・共通キー、破損値、初期値の複製を確認する。Node 環境の storageItems.ssr テストで両スコープの初期値複製と旧形式の null を確認する。書込は変更しない（L-476）。
4. src/hooks/headerMenuOrder.ts で先頭一致の索引を作る。headerMenuOrder で重複、未知の ID、旧位置優先と最後のリストの位置を確認する（L-458）。
5. src/features/notification/notification-messaging.ts で応答待ちの後始末を統一。notification-messaging の模擬ポートとタイマーで同期応答・時間切れ・例外の解放を確認する（L-108）。

全項目の後に npm run verify、Chromium E2E、依存循環検査を実施し、各コミットの関連テストを再実行する。
