# テスト環境の parse5 の脆弱性を解消する 実装プラン

設計書: `docs/superpowers/specs/2026-12-26-parse5-override-design.md`（スクラムかんばん #140）

気をつける知見: L-1889（外す条件を依存元ごとに書く、範囲指定と固定を取り違えない）、L-8309（lockfile の `libc` 欄）、L-1799（`npm ci` だけで判断しない）、L-1599（`npm ci` での確認）、L-7594（同梱コピー）

## Task 1: overrides を足す

ファイル: `package.json`、`package-lock.json`

- [ ] 変更前の記録: `npm audit` は高 4 件、`grep -c '"libc"' package-lock.json` は 78。
- [ ] `overrides` の末尾に足す。

  ```json
  "jsdom": {
    "parse5": "^8.1.1"
  },
  "@types/jsdom": {
    "parse5": "^8.1.1"
  }
  ```

- [ ] `npm install` を実行し、`package-lock.json` の差分が parse5 と entities だけなこと、`libc` 欄が 78 のままなこと、もう一度 `npm install` しても変わらないことを確かめる。
- [ ] `npm audit` が 0 件、`npm ls parse5` が 8.1.1 だけ。

## Task 2: 外す条件を書く

ファイル: `docs/02-development/github-actions-guide.md`

- [ ] 「依存の定期確認」の節の箇条書きで、`overrides` に触れた行の次に、次の 2 項目を足す。

  > - `overrides` の parse5 は、`jest-environment-jsdom` の下の `jsdom` と `@types/jsdom` が、脆弱性（GHSA-wp8c-jm64-5g84）のある 7 系を求めるための置き換え。両方の求める範囲が 8.1.1 以上の版を含む（`^8.0.0` など）ようになったら外せる。依存元と範囲は `npm explain parse5` で見る（`overridden` の行では、`was` の後ろが依存元の求める範囲）。外して `npm install` した後、`npm ls parse5` に 8.1.1 未満が無く、`npm audit` が 0 件なことを確かめる。parse5 8 系は ESM だけなので、テストの実行には `require` で ESM を読める Node（22.12 以上）が要る。
  >
  > - Vite 6 は parse5 7 系（GHSA-wp8c-jm64-5g84 の対象）を自分のファイルに同梱していて、`overrides` では置き換わらず、`npm audit` でも分からない。読むのは自分たちの Storybook の HTML だけなので受け入れる。Vite のメジャー更新のときに `grep parse5 node_modules/vite/package.json` で同梱元の範囲を見て、8.1.1 以上だけになるか、parse5 を使わなくなっていたら、この項目を消す（`^8.0.0` のように 8.1.1 未満も含む範囲なら、Vite の公開元の lockfile で版を確かめる）。

## 最後の確認

- [ ] `npm ci` で入れ直し、`npm run verify` に含まれる検査をすべて実行する（独立した検査は並行してよい。`test:budget-jst-boundary` と `tools/__tests__` の 2 件も含む）。
- [ ] `npm audit` と `npm audit --prefix firebase-functions` が 0 件。
- [ ] `node:22` のコンテナに追跡中のファイルだけを渡し、`npm ci`（ルートと functions）と全テストを実行する。macOS の tar で渡すときは `COPYFILE_DISABLE=1` を付ける（付けないと `._` で始まるファイルをテストとして拾う）。
- [ ] 確かめた `node -v` と `npm -v` を PR に書く。
