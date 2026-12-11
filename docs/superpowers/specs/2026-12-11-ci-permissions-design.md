# 設計: CI ワークフローの permissions 明示

かんばん: [#55](https://scrum-board-ajs5phscdq-an.a.run.app/items/55?project=8)  
切り出し: [#85](https://scrum-board-ajs5phscdq-an.a.run.app/items/85?project=8) Action SHA 固定、[#86](https://scrum-board-ajs5phscdq-an.a.run.app/items/86?project=8) npm audit / Dependabot、[#87](https://scrum-board-ajs5phscdq-an.a.run.app/items/87?project=8) checkout の `persist-credentials: false`

## 背景

`.github/workflows/ci.yml` に `permissions` が無く、リポジトリ既定の `GITHUB_TOKEN` 権限に依存する。

## 決めたこと（推奨案を採用）

1. **ジョブごとに `permissions` を明示する**（他スコープは書かない＝既定 none）。
   - `ci` / `e2e` とも: `contents: read` と `actions: write`（`setup-node` の npm cache 保存、および e2e の `upload-artifact`）
2. **`concurrency`**: 現行の `ci-${{ github.ref }}` + `cancel-in-progress: true` を維持する。main への連続 push では最新だけが完走する（意図どおり「最新 main のみ検証」）。
3. **やらないこと**: Action SHA 固定（#85）、npm audit / Dependabot（#86）、`persist-credentials: false`（#87。L-1057 は後続が git 認証を使わないとき false を推奨するが、本カードでは checkout 入力を変えない）。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | `ci` ジョブの `permissions` は `contents: read` と `actions: write` の 2 キーのみ |
| R2 | `e2e` ジョブも同じ 2 キーのみ |
| R3 | `on` / `concurrency` / 既存ステップは維持 |
| R4 | #85 / #86 / #87 は本カード外 |

## 完了条件

ワークフローに permissions が書かれ、CI（`ci` と `e2e`）が通ること。
