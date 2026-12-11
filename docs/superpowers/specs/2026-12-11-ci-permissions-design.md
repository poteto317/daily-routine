# 設計: CI ワークフローの permissions 明示

かんばん: [#55](https://scrum-board-ajs5phscdq-an.a.run.app/items/55?project=8)  
切り出し: [#85](https://scrum-board-ajs5phscdq-an.a.run.app/items/85?project=8) Action SHA 固定、[#86](https://scrum-board-ajs5phscdq-an.a.run.app/items/86?project=8) npm audit / Dependabot、[#87](https://scrum-board-ajs5phscdq-an.a.run.app/items/87?project=8) checkout の `persist-credentials: false`

## 背景

`.github/workflows/ci.yml` に `permissions` が無く、リポジトリ既定の `GITHUB_TOKEN` 権限に依存する。

## 決めたこと（推奨案を採用）

1. **ジョブごとに `permissions: contents: read` のみを明示する**（他スコープは書かない＝既定 none）。`actions: write` は付けない（npm cache / upload-artifact は contents:read で足り、write はトークン面を広げすぎる）。
2. **`concurrency`**: 現行を維持（最新 ref のみ完走）。
3. **やらないこと**: Action SHA 固定（#85）、npm audit / Dependabot（#86）、`persist-credentials: false`（#87）。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | `ci` ジョブの `permissions` は `contents: read` の 1 キーのみ |
| R2 | `e2e` ジョブも同じ 1 キーのみ |
| R3 | `on` / `concurrency` / 既存ステップは維持 |
| R4 | #85 / #86 / #87 は本カード外 |

## 完了条件

ワークフローに permissions が書かれ、CI（`ci` と `e2e`）が通ること。
