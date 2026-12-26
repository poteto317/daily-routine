# GitHub Actions 導入ガイド

## GitHub Actions とは

GitHub Actions は、GitHub が提供する **CI/CD（継続的インテグレーション / 継続的デリバリー）** のサービス。
リポジトリに対して特定のイベント（Push、Pull Request など）が発生したとき、あらかじめ定義した処理を **GitHub のサーバー上で自動実行** してくれる。

簡単に言うと、今まで手元で `npm run verify` を手動で実行していた作業を、**Push や PR を出すだけで GitHub が自動で実行してくれる** 仕組み。

---

## 導入する目的・メリット

### 1. ミスの早期発見

PR を出した時点で lint・型チェック・テスト・ビルドが自動実行されるため、壊れたコードが main ブランチに入ることを防げる。手元で `npm run verify` を忘れても、GitHub 側で検知できる。

### 2. コードの品質保証

すべてのPRが同じ基準（lint ルール・型安全性・テスト通過・ビルド成功）でチェックされるため、レビュー前に基本的な品質が担保される。

### 3. 環境依存の排除

ローカル環境（macOS）とは異なる環境（Ubuntu Linux）でビルド・テストが実行されるため、「自分の環境では動くけど他では動かない」問題を検出できる。

### 4. レビューの効率化

PR 上に CI の結果（Pass / Fail）が表示されるので、レビュアーはコードの内容に集中できる。

### 5. 無料で使える

パブリックリポジトリは無制限、プライベートリポジトリでも月2,000分まで無料。

---

## 基本用語

| 用語                         | 説明                                                          |
| ---------------------------- | ------------------------------------------------------------- |
| **Workflow（ワークフロー）** | `.github/workflows/` に置く YAML ファイル。自動化の定義全体。 |
| **Event（イベント）**        | ワークフローを起動するトリガー。例: `push`, `pull_request`。  |
| **Job（ジョブ）**            | ワークフロー内の処理の単位。1つの仮想マシン上で実行される。   |
| **Step（ステップ）**         | ジョブ内の個々の処理。コマンド実行やアクションの呼び出し。    |
| **Action（アクション）**     | 再利用可能な処理の部品。`actions/checkout` など。             |
| **Runner（ランナー）**       | ワークフローが実行されるサーバー。GitHub が無料で提供。       |

---

## ファイル構成

```
.github/
├── workflows/
│   └── ci.yml          ← 今回作成した CI ワークフロー
├── dependabot.yml      ← Action と npm の依存の更新 PR を作る設定
├── ISSUE_TEMPLATE/     ← 既存（Issue テンプレート）
│   ├── fix---バグ.md
│   ├── feature---機能.md
│   └── idea---検討中の機能.md
└── copilot-instructions.md  ← 既存（Copilot 設定）
```

### ファイルの役割

| ファイル                   | 役割                                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci.yml` | CI ワークフローの定義ファイル。push / PR 時に lint・型チェック・テスト・ビルドを自動実行する。                              |
| `.github/workflows/`       | GitHub Actions が認識するワークフロー置き場。このディレクトリにある `.yml` ファイルが自動的にワークフローとして登録される。 |
| `.github/dependabot.yml`   | Dependabot の設定ファイル。CI で使う Action と npm の依存の更新を月次で確認し、PR を作る。                                  |

---

## 外部 Action のコミット SHA 固定

`ci.yml` の外部 Action は、タグ（`@v4` など）ではなくフルコミット SHA（40 桁）で参照する。タグは付け替えられるため、同じ指定のままでも実行されるコードが後から変わり得る。どの版かが分かるように、同じ行に版の注記を書く。

```yaml
uses: actions/checkout@<コミット SHA> # vX.Y.Z
```

以降のコード例の `<コミット SHA>` と `vX.Y.Z` は書き方を示すもので、実際の値は `.github/workflows/ci.yml` を見る。この形は `src/__tests__/ciActionsPinned.contract.test.ts` が検査する（`./` で始まるリポジトリ内の参照は対象外）。

更新は Dependabot が作る PR で行う（`.github/dependabot.yml`、月次）。メジャー版の更新も PR として提案されるため、取り込むかは PR ごとに判断する。

**注意**: GitHub Actions が無効な間も Dependabot の更新 PR は作られる見込みだが、CI は走らない。取り込む前に手元で確かめる。

---

## 依存の定期確認

`.github/dependabot.yml` により、ルートと `firebase-functions/` の npm の依存は月に 1 回確認され、更新の PR が作られる。minor と patch はディレクトリごとに 1 つの PR にまとまる。脆弱性のセキュリティ更新は、リポジトリ設定により個別の PR で随時作られる。

- 定期更新の PR は、項目ごとに 5 件が開いていると新しく作られない（セキュリティ更新は別枠）。取り込まないものは閉じる。
- 定期更新の対象は直接の依存。推移的な依存と `overrides` で固定した版は、`npm audit`（2 つのディレクトリ）と Dependabot の警告で気付く（セキュリティ更新の PR が作られないことがある）。
- `overrides` の parse5 は、`jest-environment-jsdom` の下の `jsdom` と `@types/jsdom` が、脆弱性（GHSA-wp8c-jm64-5g84）のある 7 系を求めるための置き換え。両方の求める範囲が 8.1.1 以上の版を含む（`^8.0.0` など）ようになったら外せる。依存元と範囲は `npm explain parse5` で見る（`overridden` の行では、`was` の後ろが依存元の求める範囲）。外して `npm install` した後、`npm ls parse5` に 8.1.1 未満が無く、`npm audit` が 0 件なことを確かめる。parse5 8 系は ESM だけなので、テストの実行には `require` で ESM を読める Node（22.12 以上）が要る。
- Vite 6 は parse5 7 系（GHSA-wp8c-jm64-5g84 の対象）を自分のファイルに同梱していて、`overrides` では置き換わらず、`npm audit` でも分からない。読むのは自分たちの Storybook の HTML だけなので受け入れる。Vite のメジャー更新のときに `grep parse5 node_modules/vite/package.json` で同梱元の範囲を見て、8.1.1 以上だけになるか、parse5 を使わなくなっていたら、この項目を消す（`^8.0.0` のように 8.1.1 未満も含む範囲なら、Vite の公開元の lockfile で版を確かめる）。
- `npm audit` は、月次の更新 PR を扱うときに実行する。
- 取り込み前の `npm ci` は依存の `preinstall` / `postinstall` などを手元で実行し、続く `npm run verify` などは依存のコードも実行する。実行する前に、PR のブランチで `git diff -U6 origin/main...HEAD -- package-lock.json firebase-functions/package-lock.json` を見て、新しく増えた依存と、`"hasInstallScript": true` の付いた依存の追加や版の変更を確かめる。心当たりのないものがあれば実行せず、公開元と変更内容を調べる。
- GitHub Actions が無効な間は CI が走らない。取り込む前に、PR のブランチで `npm ci`、`npm ci --prefix firebase-functions`、`npm run verify`、`npm run verify:icons`、`npm run test:e2e` を実行する。Node は `.nvmrc` の版を使う。Playwright を更新する PR では `npx playwright install chromium` も実行する。
- 組の依存（react と react-dom、next と eslint-config-next など）の major は依存ごとに別の PR で作られるため、1 つのブランチにまとめて 1 つの PR にしてから取り込み、`--legacy-peer-deps` を足して通さない。`firebase-functions/.npmrc` は `legacy-peer-deps=true` のため、版の整合は別に確かめる。

---

## ci.yml の設定内容（1行ずつの解説）

### ワークフロー名

```yaml
name: CI
```

GitHub の Actions タブや PR 上に表示される名前。わかりやすい名前をつける。

---

### トリガー条件（`on`）

```yaml
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
```

| 設定                             | 意味                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------- |
| `push: branches: [main]`         | main ブランチに直接 push（またはマージ）した時に実行                                  |
| `pull_request: branches: [main]` | main ブランチに対する PR が開かれた / コミットが追加された / 再オープンされた時に実行 |

**なぜ両方必要か**: PR 作成時はマージ前の検証、push 時はマージ後の最終確認。

---

### 同時実行制御（`concurrency`）

```yaml
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
```

| 設定                          | 意味                                                                                                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `group: ci-${{ github.ref }}` | 同じブランチ/PRに対する実行をグループ化。`github.ref` は push 時は `refs/heads/ブランチ名`、PR 時は `refs/pull/番号/merge` になるため、PR ごとに独立したグループになる |
| `cancel-in-progress: true`    | 新しいコミットが push されたら、実行中の古い CI をキャンセル                                                                                                           |

**メリット**: PR に連続でコミットを push した場合、古いCIが無駄に走り続けるのを防ぎ、GitHub Actions の実行時間（プライベートリポジトリの場合は利用枠）を節約できる。

---

### ジョブ定義（`jobs`）

```yaml
jobs:
  ci:
    name: Lint / Typecheck / Test / Build (Node ${{ matrix.node-version }})
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        node-version: ["22.x", "24.x"]
```

| 設定                     | 意味                                                                                                                                                                                                           |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci:`                    | ジョブID（内部的な識別子）                                                                                                                                                                                     |
| `name:`                  | GitHub UI に表示されるジョブ名。Node バージョンも表示して判別しやすくする                                                                                                                                      |
| `runs-on: ubuntu-latest` | Ubuntu Linux の最新版で実行（GitHub が無料提供）                                                                                                                                                               |
| `strategy.matrix`        | Node 22.x / 24.x の2系統で並列実行し、Cloud Functions でも使用している 24.x との互換性を含めて担保する。各バージョンの LTS フェーズは [公式スケジュール](https://nodejs.org/en/about/previous-releases) を参照 |

---

### ステップ 1: チェックアウト

```yaml
- name: Checkout repository
  uses: actions/checkout@<コミット SHA> # vX.Y.Z
  with:
    persist-credentials: false
```

リポジトリのコードを Runner にダウンロードする。GitHub 公式アクション。これがないとコードにアクセスできない。

`persist-credentials: false` で、`GITHUB_TOKEN` を作業コピーの git 設定に残さない（後続の依存のスクリプトから読ませない）。

---

### ステップ 2: Node.js セットアップ

```yaml
- name: Setup Node.js
  uses: actions/setup-node@<コミット SHA> # vX.Y.Z
  with:
    node-version: ${{ matrix.node-version }}
    cache: npm
    cache-dependency-path: |
      package-lock.json
      firebase-functions/package-lock.json
```

| 設定                                       | 意味                                                                                                                                                                                           |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node-version: ${{ matrix.node-version }}` | matrix で定義した Node.js バージョンを使う                                                                                                                                                     |
| `cache: npm`                               | npm キャッシュを有効化。2回目以降の `npm ci` が高速になる                                                                                                                                      |
| `cache-dependency-path`                    | ルートと Cloud Functions の両方の lock ファイル（`package-lock.json`、`firebase-functions/package-lock.json`）をキャッシュキーに使う。指定するとルートの既定値が使われなくなるため、両方を書く |

**Node.js 22.x / 24.x を使う理由**: 22.x / 24.x はいずれも LTS ラインのバージョン（最新フェーズは [公式リリーススケジュール](https://nodejs.org/en/about/previous-releases) を参照）。24.x は Cloud Functions でも使用しているバージョンのため、両系統で実行することでバージョン間の互換性を確認する。

---

### ステップ 3: 依存パッケージのインストール

```yaml
- name: Install dependencies
  run: npm ci
```

| `npm ci` vs `npm install` | 違い                                                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                  | `package-lock.json` に完全に従ってインストール。lock ファイルと `package.json` に差分があるとエラーになる。CI 向き。 |
| `npm install`             | `package.json` を基準にインストールし、lock ファイルを更新する可能性がある。開発時向き。                             |

---

### ステップ 4: Cloud Functions の依存パッケージのインストール

```yaml
- name: Install Cloud Functions dependencies
  run: npm ci --prefix firebase-functions
```

`firebase-functions/package-lock.json` に従い、Cloud Functions 側の依存パッケージをインストールする。ルートの jest が `firebase-functions/src` のテストも実行し、Cloud Functions 側の依存（Anthropic SDK など）を import するため、ルートの `npm ci` だけでは足りない。

---

### ステップ 5: アイコンアセットの同期チェック

```yaml
- name: Verify icon assets are in sync
  run: npm run verify:icons
```

`public/icon.svg` から再生成したピクセルデータと、コミット済み PNG のピクセルデータを比較し、SVG 編集時のアイコン再生成忘れを検知します。OS/アーキテクチャ差異を吸収するため、デコード後のピクセルデータで比較しています。

---

### ステップ 6: Tailwind 短縮記法チェック

```yaml
- name: Tailwind shorthand scan
  run: npm run tailwind:scan
```

`tools/tailwind/check-shorthand.mjs` によるカスタムスクリプト。このプロジェクト独自のルールに基づき、Tailwind CSS の非推奨な書き方がないかを検出する。

---

### ステップ 7: ESLint

```yaml
- name: Lint
  run: npm run lint
```

ESLint で静的解析を実行。`--max-warnings 0` により、warning も含めすべての問題をエラーとして扱う。

---

### ステップ 8: TypeScript 型チェック

```yaml
- name: Type check
  run: npm run typecheck
```

`tsc --noEmit` で型チェックのみ実行。`tsconfig.json`（本体コード）と `tsconfig.test.json`（テストコード）の両方をチェック。

---

### ステップ 9: Cloud Functions の型チェック

```yaml
- name: Type check Cloud Functions
  run: npm run typecheck:functions
```

`tsc --noEmit -p firebase-functions` で、Cloud Functions 側の `tsconfig.json` を使って型チェックのみ実行する（`lib/` は出力しない）。ルートの `typecheck` は `firebase-functions` を除外しているため、別の手順でチェックしている。手元の `npm run verify:fast` にも含まれる。

---

### ステップ 10: テスト

```yaml
- name: Run tests
  run: npm test -- --runInBand
```

Jest テストをシリアル実行（`--runInBand`）で実行。CI 環境での安定性を高めるためシリアル実行を指定している。

---

### ステップ 11: ビルド

```yaml
- name: Build
  run: npm run build
  env:
    NEXT_PUBLIC_FIREBASE_API_KEY: dummy
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: dummy
    ...
    NEXT_PUBLIC_FUNCTIONS_URL: dummy
```

Next.js のプロダクションビルドを実行。ビルドが成功することを検証する。

**`env:` にダミー値を設定している理由**: Firebase の環境変数はビルド時に参照されるが、CI ではビルドが通ることの検証が目的であり、実際の Firebase 接続は不要。ダミー値を設定することで、環境変数が未定義によるビルドエラーを回避している。

---

### E2E テストジョブ（`e2e`）

```yaml
e2e:
  name: E2E Tests (Playwright)
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@<コミット SHA> # vX.Y.Z
      with:
        persist-credentials: false
    - uses: actions/setup-node@<コミット SHA> # vX.Y.Z
      with:
        node-version: "24.x"
    - run: npm ci
    - run: npx playwright install --with-deps chromium
    - run: npm run test:e2e
    - uses: actions/upload-artifact@<コミット SHA> # vX.Y.Z
      if: ${{ !cancelled() }}
      with:
        name: playwright-report
        path: playwright-report/
```

- **Playwright による統合検証**: 実ブラウザ（Chromium）を起動し、主要機能（認証モック、ルーティン、家計簿、Todo、データ同期等）のシナリオテストを自動実行
- **成果物保存**: テスト失敗時にもレポートを 7 日間 GitHub Artifacts として保存し、デバッグを可能にする

---

## 実行の流れ（ライフサイクル）

```
開発者が PR を作成 / コミットを push
         ↓
GitHub が .github/workflows/ci.yml を検出
         ↓
並列実行:
  ├── [ci] ジョブ (Node 22.x / 24.x マトリクス):
  │     [Checkout] → [Setup Node] → [npm ci] → [npm ci (functions)]
  │     → [verify:icons] → [tailwind:scan] → [lint] → [typecheck]
  │     → [typecheck (functions)] → [test] → [build]
  │
  └── [e2e] ジョブ (Node 24.x):
        [Checkout] → [Setup Node] → [npm ci] → [Install Playwright] → [test:e2e]
        → [Upload Report]
         ↓
結果が PR ページに表示（✅ Pass / ❌ Fail）
```

---

## PR での見え方

PR を作成すると、以下のように CI の結果が表示される:

- **✅ All checks have passed** — すべてのステップが成功
- **❌ Some checks were not successful** — いずれかのステップが失敗

失敗した場合は「Details」リンクからログを確認し、どのステップで何が原因で失敗したかを調べることができる。

---

## 有効化する手順

このワークフローを有効化するには:

1. `.github/workflows/ci.yml` をコミットする
2. GitHub に push する
3. 自動的に認識されて有効化される

特別な設定画面での操作は不要。`.github/workflows/` ディレクトリに YAML ファイルがあれば、GitHub が自動的にワークフローとして登録する。

---

## ブランチ保護ルール（オプション・推奨）

CI が通らない PR のマージを防ぐため、GitHub のリポジトリ設定でブランチ保護ルールを設定できる:

1. GitHub リポジトリ → Settings → Branches
2. 「Add branch ruleset」または「Add classic branch protection rule」
3. Branch name pattern: `main`
4. 「Require status checks to pass before merging」を有効化
5. 必須チェックに Node 22.x / 24.x の `CI` ジョブを追加

これにより、CI が Pass しないと main へのマージができなくなる。

**注意**: この設定は GitHub の Web UI で行うもの。ワークフローファイルだけでは自動設定されない。CI を導入して動作確認ができた後に設定することを推奨。

---

## よくある質問

### Q: ローカルで `npm run verify` を実行する必要はなくなる？

A: CI が代替してくれるので、push 前に毎回実行する義務はなくなる。ただし、push → CI 失敗 → 修正 → 再 push のサイクルは時間がかかるため、大きな変更の前にはローカルで事前確認するのがおすすめ。

### Q: CI の実行時間はどのくらい？

A: プロジェクトの規模にもよるが、このワークフローでは 2〜5 分程度が目安。`cache: npm` によるキャッシュで2回目以降は短縮される。

### Q: プライベートリポジトリだと料金がかかる？

A: GitHub Free プランでは月 2,000 分まで無料。このプロジェクトの CI は 1 回あたり数分なので、通常の開発頻度であれば無料枠内に収まる。

### Q: Firebase の実際のキーを GitHub に設定する必要はある？

A: 今回の CI ワークフローではビルドの成否確認のみが目的なので、ダミー値で十分。将来的にデプロイの自動化を導入する場合は、GitHub Secrets に実際のキーを登録する必要がある。

### Q: `npm run verify` との違いは？

A: 実行される内容はほぼ同じ。違いは以下:

| 項目             | `npm run verify` | GitHub Actions CI             |
| ---------------- | ---------------- | ----------------------------- |
| 実行場所         | ローカル PC      | GitHub のサーバー             |
| 実行タイミング   | 手動             | Push / PR 時に自動            |
| Node.js          | ローカル環境依存 | Node 22.x / 24.x              |
| OS               | macOS            | Ubuntu Linux                  |
| テストモード     | 通常             | シリアル実行（`--runInBand`） |
| ビルドの環境変数 | `.env.local`     | ダミー値                      |

---

## 今後の拡張案

導入後、必要に応じて以下の拡張が可能:

| 拡張                    | 内容                                                                     |
| ----------------------- | ------------------------------------------------------------------------ |
| **Vercel 自動デプロイ** | main マージ時に Vercel へ自動デプロイ（Vercel の GitHub 連携で対応可能） |
| **カバレッジレポート**  | テストカバレッジの結果を PR にコメントとして投稿                         |
| **Lighthouse CI**       | パフォーマンス・アクセシビリティの自動チェック                           |
