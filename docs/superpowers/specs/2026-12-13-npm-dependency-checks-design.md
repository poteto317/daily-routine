# 依存の既知の脆弱性を定期確認する 設計

かんばんカード: https://scrum-board-ajs5phscdq-an.a.run.app/items/86?project=8

## 現状

- リポジトリ設定では Dependabot の警告とセキュリティ更新が有効。ただし設定はリポジトリのファイルに無い。
- `.github/dependabot.yml` は `github-actions` の月次更新だけ。
- 依存を持つ `package.json` は、ルートと `firebase-functions/` の 2 か所（`tools/fcm-sw/package.json` は type の指定だけ）。
- 2026-12-13 の `npm audit`: ルートは 4 件（critical 2）、`firebase-functions` は 7 件（critical 2）。
- GitHub Actions は無効。CI で `npm audit` を動かしても実行されない。

## 決めたこと（利用者の決定: npm の月次更新を追加する）

1. `.github/dependabot.yml` に `npm` の設定を 2 つ足す（`directory` は `/` と `/firebase-functions`）。
   - `schedule.interval` は `monthly`。
   - `groups` は `npm-minor-patch: { update-types: ["minor", "patch"] }`。`major` は個別の PR のまま。
   - `commit-message.prefix` は `build(deps)`（`include` は使わない。開発用の依存も同じ接頭辞）。
   - 開いておける PR の上限は既定（項目ごとに 5）のまま。
   - `github-actions` の設定は変えない。
   - group は定期更新だけに効く。セキュリティ更新は今までどおり個別の PR で随時作られ、接頭辞は同じ設定が使われる。
2. テスト（下記）を足す。
3. `docs/02-development/github-actions-guide.md` に、依存の定期確認の節を足す。内容: 月次の更新 PR（minor と patch はまとめる）、セキュリティ更新はリポジトリ設定により個別の PR で随時作られること、手元の確認は `npm audit`（2 つのディレクトリ）、Actions が無効な間は取り込む前に手元で確かめること。加えて次も書く。
   - 定期更新の PR は項目ごとに 5 件が開いていると新しく作られない（セキュリティ更新は別枠）。取り込まないものは閉じる。
   - 定期更新は直接の依存が対象。推移的な依存と `overrides` で固定した版は、`npm audit` と Dependabot の警告で気付く。
   - `npm audit` は月次の更新 PR を扱うときに実行する。
   - `npm ci` などは依存のコードを手元で実行するため、先にロックファイルの差分で、増えた依存とインストールスクリプトを持つ依存の変化を確かめる。
   - 取り込み前に、PR のブランチで `npm ci`、`npm ci --prefix firebase-functions`、`npm run verify`、`npm run verify:icons`、`npm run test:e2e` を実行する。
   - 組の依存（react と react-dom、next と eslint-config-next など）の major は 1 つの PR に揃え、`--legacy-peer-deps` を足して通さない。`firebase-functions/.npmrc` は `legacy-peer-deps=true` のため、版の整合は別に確かめる。

   「今後の拡張案」の表の「依存パッケージ更新」の行は消す。ファイル構成の図と役割表、`dependabot.yml` の冒頭コメントは、npm も対象だと分かる記述にする。

## 非対象・限界

- 今ある脆弱性の修正はしない。
- CI に `npm audit` の手順は足さない。
- リポジトリ設定は変えない。
- Dependabot が実際に PR を作ることは、マージ後でないと確かめられない。

## テスト

`src/__tests__/dependabotNpm.contract.test.ts`。`dependabot.yml` からコメント行を除き、 `- package-ecosystem` ごとの区切りに分けて文字列で確かめる（YAML の読み取りの依存は足さない）。`/` と `/firebase-functions` のそれぞれに、`npm` の区切りがちょうど 1 つあり、`monthly`、`npm-minor-patch` の `update-types`、`build(deps)` を持つことを確かめる。`directory` は行全体で一致させ、`update-types` は minor と patch だけであることを確かめる。区切り全体を期待する内容と一致で比べ、上限や ignore などのキーの追加も失敗させる。変更前の設定では失敗し、変更後に成功する。
