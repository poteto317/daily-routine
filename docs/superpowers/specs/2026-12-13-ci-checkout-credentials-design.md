# CI の checkout で認証情報を残さない 設計

かんばんカード: https://scrum-board-ajs5phscdq-an.a.run.app/items/87?project=8

## 現状

- `.github/workflows/ci.yml` の `actions/checkout`（v4.4.0、SHA 固定）は 2 か所（`ci` ジョブと `e2e` ジョブ）。どちらも `persist-credentials` を指定していない。
- 既定値は `true` で、`GITHUB_TOKEN` が作業コピーの `.git/config` に残り、ジョブの終了時まで後続のステップ（`npm ci` で動く依存のスクリプトなど）から読める。
- 2 つのジョブの後続ステップは、認証の要る git 操作をしない。
- 権限は `contents: read` に絞ってある。GitHub Actions は現在このリポジトリで無効。

## 決めたこと

1. 2 か所の checkout に `with: persist-credentials: false` を付ける。
2. テストで、`.github/workflows` のすべての `actions/checkout` のステップがこの指定を持つことを確かめる。
3. `docs/02-development/github-actions-guide.md` の checkout の例のうち、ステップの説明と e2e ジョブの例の 2 か所に同じ指定を足し、ステップの説明に理由を 1 行書く。SHA 固定の書き方を示す 1 行の例は変えない。

## 非対象・限界

- 権限、Action の版、ほかのステップは変えない。
- Actions が無効のため、CI 上の実行は確かめられない。

## テスト

`src/__tests__/ciActionsPinned.contract.test.ts` に足す。コメント行と空行を除き、`actions/checkout` のステップを、ステップの先頭以下の深さに戻る行で打ち切って取り出す。1 つ以上あり、すべてが `with:` の直下に `persist-credentials: false`（引用符なし）を持つことを確かめる。キーの順番は問わない。ブロック文字列の中や次のジョブにある指定を認めないことは、固定の入力で確かめる。
