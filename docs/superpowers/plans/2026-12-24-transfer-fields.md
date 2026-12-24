# データ転送の実装計画

[設計](../specs/2026-12-24-transfer-fields-design.md) に沿い、src/features/settings 内で以下を順に別コミットにする。各段階で `npm test -- --runInBand src/features/settings/` を実行する。

1. transferPayloadRestore.ts の生成処理を共有する。transferPayloadRestore.test.ts で欠落・明示的な undefined・null の無視、空文字の存在判定と保存、検証時に保存されないことを確認する。
2. 同じファイルで形式エラーの既定値を設定する。dataTransferGroups.ts と transferGroups 内の家計簿・記録・Todo で重複した指定のみ削除する。既定文と個別指定を検証する。
3. dataTransferStateActions.ts で選択済みファイルの結果生成をまとめる。dataTransferStateActions.test.ts で未選択・取消・成功・解析失敗に加え、保存例外でも入力をクリアし再読込しないことを検証する。
4. useTransferControls.ts を useExportTransferState と useImportTransferState から呼ぶ。useDataTransferState.test.tsx で一方の選択・実行が他方に影響しないことを検証する。

設計と計画は別コミットにする。既存の dataTransferHelpers と dataTransferGroups のテストで形式・保存前の検証・更新通知を確認し、差分で復元順の維持を確認する。最後に `npm run verify` と `npm run test:e2e` で全体とブラウザ上の入出力を検証する。
