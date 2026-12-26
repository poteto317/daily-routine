# テスト環境の parse5 の脆弱性を解消する 設計書

対象: スクラムかんばん #140

## 目的

`npm audit` に残る高の警告 4 件（parse5 のサービス拒否、GHSA-wp8c-jm64-5g84）を無くし、新しい重要な警告に気付けるようにする。

## 現状

- 警告の元は parse5 7.3.0 の 1 件。直接の依存 `jest-environment-jsdom` 30.5.2 の下の 2 つ、`jsdom` 26.1.0 と `@types/jsdom` 21.1.7 が、どちらも parse5 の 7 系を求めている。
- 修正版は 8.1.1 以上だけで、7 系の修正版は無い。`jest-environment-jsdom` は 30.5.2 が最新。
- `npm audit fix` は「直せる」と表示するが、実行しても lockfile は変わらず、警告も残る。
- 開発用の依存だけで、本番の依存（`npm audit --omit=dev`）の警告は 0 件。

## 決めたこと

1. `package.json` の `overrides` で、`jsdom` と `@types/jsdom` の下の parse5 を `^8.1.1` にする。既存の書き方に合わせて、依存元ごとに書く。全体への指定にしないのは、後で別の依存が parse5 を使うようになったとき、気付かずに版を変えないため。
2. 値は範囲指定（`^8.1.1`）にする。lockfile では 8.1.1 になる。
3. parse5 8 系は ESM だけで配布される。`jsdom` は `require` で読むので、`require` で ESM を読める Node（22.12 以上）が要る。`.nvmrc` は 24、README と CI の対象は 22.x と 24.x なので、22.12 以上なら条件を満たす。ただし GitHub Actions は無効なので、22 系は `node:22` のコンテナで `npm ci` と全テストを実行して確かめる。確かめた Node と npm の版を PR に残す。Jest の設定は変えない。
4. 外す条件を `docs/02-development/github-actions-guide.md` の「依存の定期確認」の節に書く。`jest-environment-jsdom` が使う `jsdom` と `@types/jsdom` の両方の求める範囲が、parse5 8.1.1 以上の版を含む（`^8.0.0` など）ようになったら外せる。外した後に、入った版と `npm audit` の結果を確かめる。

## 対象外

直接の開発用の依存 `vite` 6.4.6（Storybook が使う）は、parse5 7 系のコードを自分のファイルに同梱している。`overrides` では置き換わらず、`npm audit` と `npm ls parse5` にも出ない。同じ欠陥が残るが、読むのは自分たちの Storybook の HTML だけなので受け入れる。解消するのは Vite のメジャー更新のときで、この変更には含めない。

## 受け入れ条件

- `npm audit` の警告が 0 件（ルート。functions は元から 0 件）。
- `npm ls parse5` に 8.1.1 未満が無い。
- lockfile の変更が parse5 と、その依存の entities だけ。`npm install` をもう一度実行しても変わらない。
- `npm ci` で入れ直した状態で、`npm run verify` に含まれる検査がすべて通る。

## 影響

テストの実行環境だけが変わる。Vite に同梱された parse5 は変わらない。配布物に parse5 は入らない。
