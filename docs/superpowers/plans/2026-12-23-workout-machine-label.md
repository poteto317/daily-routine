# 「マシン（種目名）」表記 実装プラン（#115）

設計: `docs/superpowers/specs/2026-12-23-workout-machine-label-design.md`

## Task 1: 文言の変更

1. 旧文言を直書きしている既存テストの期待値を新しい表記にし、失敗を確認する（値を書き写すだけのテストは足さない）
2. `locales/ja.json` を設計の表どおりに変える
3. 直書きの「種目名」に依存する既存のテスト・story・e2e を `git grep` で探し、直す

## Task 2: 文書

`docs/04-reference/features.md` の運動記録の節を直す（追記・置換の箇所だけ）。

## 仕上げ

`npm test`、`npm run lint`、`npm run typecheck`、`npm run build`、変更ファイルの prettier。
