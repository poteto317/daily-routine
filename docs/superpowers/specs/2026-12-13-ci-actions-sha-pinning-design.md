# CI の外部 Action をコミット SHA に固定する 設計

かんばんカード: https://scrum-board-ajs5phscdq-an.a.run.app/items/85?project=8

## 現状

`.github/workflows/ci.yml` は `actions/checkout@v4`（2 か所）、`actions/setup-node@v4`（2 か所）、`actions/upload-artifact@v4`（1 か所）をタグで参照している。タグは付け替えられるため、参照先のコードが後から変わり得る。ワークフローはこの 1 ファイルだけ。

## 決めたこと

1. 5 か所を、次のフルコミット SHA にし、同じ行に版の注記を書く（`uses: actions/checkout@<SHA> # v4.4.0`）。2026-12-13 に GitHub API で、`v4` タグと各版のタグが同じコミットを指すことを確認した。版は上げない。
   - `actions/checkout`: `11d5960a326750d5838078e36cf38b85af677262`（v4.4.0）
   - `actions/setup-node`: `49933ea5288caeca8642d1e84afbd3f7d6820020`（v4.4.0）
   - `actions/upload-artifact`: `ea165f8d65b6e75b540449e92b4886f43607fa02`（v4.6.2）
2. `.github/dependabot.yml` を新規に作り、`github-actions` を月次で更新する（利用者の決定）。コミットの接頭辞は `chore(ci)`。npm の定期更新は足さない。メジャー版の更新も PR として提案される（取り込むかは PR で判断する）。
3. テストで、`.github/workflows/` のすべての外部 `uses:` が 40 桁の SHA と `# vX.Y.Z` 形式の注記を持つことを確かめる。`./` で始まる参照は対象外。
4. `docs/02-development/github-actions-guide.md` に、SHA で固定すること・版の注記・更新は Dependabot の PR で行うことを 1 節足し、YAML のコード例のタグ参照は `actions/checkout@<コミット SHA> # vX.Y.Z` の形にし、実際の値は `ci.yml` を見ると書く（値を書き写すと更新のたびに古くなる）。「ファイル構成」と「ファイルの役割」に `dependabot.yml` を足し、足す節には、`src/__tests__/ciActionsPinned.contract.test.ts` が形を検査することも書く。「今後の拡張案」の Dependabot の行は「npm の依存更新」に限る。用語表の「`actions/checkout@v4` など」は版を省いた「`actions/checkout` など」にする。

## 非対象・限界

- このリポジトリは現在 GitHub Actions が無効（`actions/permissions` の `enabled: false`。CI の最後の実行は 2026-12-08）。この変更は CI 上で実行して確かめられない。設定は変えない。
- Dependabot の更新 PR は Actions が無効でも作られる見込みだが、CI は走らない。取り込む前に手元で確かめる。この注意はガイドにも書く。
- リポジトリ設定の「SHA 固定を必須にする」は変えない。
- Action の内部が参照する別の Action は固定できない。
- npm audit と npm の Dependabot はカード 86 で扱う。
- checkout の `persist-credentials: false` はカード 87 で扱う。
- `.github/actions/` の複合 Action は今は無く、テストの対象にしない。

## テスト

`src/__tests__/ciActionsPinned.contract.test.ts` に置く。

- `.github/workflows/` の `.yml` と `.yaml` から、コメント行を除いて `uses` のキーを含む行をすべて集める（引用符や `{ }` を使う書き方も拾う）。
- 1 件以上集まることを確かめる（空振りで成功しないようにする）。
- すべての行が `uses:` か `- uses:` で始まり、値が `./` の参照か上の 3 の形であることを確かめる（想定外の書き方は失敗させる）。固定前のワークフローでは失敗し、固定後に成功する。
- `.github/dependabot.yml` に `github-actions` の設定があることを確かめる。
