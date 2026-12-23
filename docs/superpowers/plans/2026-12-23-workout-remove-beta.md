# 運動記録の BETA ラベル削除 実装プラン（#116）

設計: `docs/superpowers/specs/2026-12-23-workout-remove-beta-design.md`

## Task 1: メニュー項目

1. 既存の `src/config/__tests__/index.test.ts` に、`workout-tracker` が `badge` を持たないことを確かめるテストを足し、失敗を確認する
2. `src/config/locales/ja.json` の `workout-tracker` から `badge` を削除し、通ることを確認する

## Task 2: 文書

設計の 2 ファイルから運動記録の BETA 表記を外す。

## 仕上げ

`npm test`、`npm run lint`、`npm run typecheck`、`npm run build`、変更ファイルの prettier。
