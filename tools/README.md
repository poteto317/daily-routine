# 開発・運用補助ツール (`tools/`)

デイリールーティン管理アプリの開発・ビルドを補助するスクリプト群です。

## 概要

本ディレクトリには、環境設定・コード品質検証・PWA アセット生成などを担うツールが配置されています。主要なスクリプトは `package.json` の npm スクリプトとして登録されています。

| ツール                               | npm コマンド                    | 役割                                                           |
| ------------------------------------ | ------------------------------- | -------------------------------------------------------------- |
| `generate-firebase-messaging-sw.mjs` | `npm run generate:fcm-sw`       | `.env.local` から FCM Service Worker を自動生成                |
| `tailwind/check-shorthand.mjs`       | `npm run tailwind:scan` / `fix` | Tailwind CSS v4 の shorthand クラス構文の検査と自動修正        |
| `generate-icons.mjs`                 | `npm run generate:icons`        | PWA 用アイコン（各サイズ・マスク可能アイコン）の自動生成       |
| `verify-icons-in-sync.mjs`           | `npm run verify:icons`          | `public/icon.svg` と PNG アイコンの一致の検証                  |
| `verify-sw-precache.mjs`             | `npm run verify:sw-precache`    | 事前キャッシュがホームの表示に要るものだけかの検証（ビルド後） |
| `verify-csp-nonce.mjs`               | `npm run verify:csp-nonce`      | 本番相当の応答の CSP が nonce を使うかの検証（ビルド後）       |
| `compare-login-lcp.mjs`              | なし                            | ログインとホームの LCP の比較（下の節を参照）                  |

管理者向けの運用 CLI や、エージェント API の詳細仕様は公開リポジトリの対象外です。

---

## ツール詳細

### 1. Firebase Messaging SW 自動生成 (`tools/generate-firebase-messaging-sw.mjs`)

公開リポジトリに実環境の Firebase 秘密設定（API Key 等）を残さないため、Service Worker をビルド・起動時に動的生成します。

- **入力**: `public/firebase-messaging-sw.template.js` および `.env.local`
- **出力**: `public/firebase-messaging-sw.js`（Git 管理外）
- **実行契機**: `npm run dev`, `npm run build`, `npm run start` の実行前に自動実行

---

### 2. Tailwind Shorthand チェッカー (`tools/tailwind/check-shorthand.mjs`)

Tailwind CSS v4 における shorthand クラス（冗長なプロパティ定義）を静的解析し、標準的なクラスへの統一を支援します。

```bash
# 検査のみ（CI や npm run verify で実行）
npm run tailwind:scan

# 自動修正（--fix オプション付きで実行）
npm run tailwind:fix
```

---

### 3. PWA アイコン生成・検証 (`tools/generate-icons.mjs`, `verify-icons-in-sync.mjs`)

PWA マニフェストおよび各種デバイス（iOS, Android）で必要とされるアプリアイコンを統一ルールで生成・検証します。

- **`tools/generate-icons.mjs`**: 各種解像度の PNG アイコン、およびセーフゾーンを考慮したマスク可能（maskable）アイコンを生成
- **`tools/verify-icons-in-sync.mjs`**: `public/icon.svg` から作り直した画像と、`public/` にある PNG を画素で比べ、欠けや違いがあれば失敗する（CI と手動で実行）。`src/config` や `manifest.json` は見ない

---

## 関連ドキュメント

- [セットアップチェックリスト](../docs/01-getting-started/SETUP_CHECKLIST.md)
- [開発ガイドライン](../docs/02-development/README.md)

## ログインとホームの LCP 比較

同じ依存と Chromium で変更前後の本番ビルドを比較する。信頼できるローカルの2つの作業ディレクトリで、Firebase と Functions の接続設定を外し、`NEXT_PUBLIC_ENABLE_LOCAL_AUTH=true` を指定してそれぞれ `npm run build` する。実サービス向けの設定は使わない。

1. 各ディレクトリで `npm run start -- -H 127.0.0.1 -p 39831` を起動する。変更後はポートを 39832 にする。各ルートを一度取得して起動待ちを除く。
2. 本ツールがあるリポジトリのルートで `node tools/compare-login-lcp.mjs 39831 39832` を実行する。引数は変更前、変更後の順。計測中は他のビルドを避け、終了後は両サーバーを停止する。
3. JSON 行の `summary` を確認する。未ログイン12組、疑似認証済み6組を毎回新しいコンテキストで測る。各版の LCP（ms）と LCP 前に取得開始した JS 転送量（バイト）は中央値。`delta` は各組の変更後から変更前を引いた値の中央値。`beforeFirst` と `afterFirst` は順序別の差の中央値。`slower` と `faster` は同値を除いた増減回数。

幅390、高さ844、下り1.6 Mbps、上り0.75 Mbps、遅延150 ms、CPU 4倍減速。対象ボタンの表示から1.2秒後まで観測する。ローカル比較用であり、実端末や Firebase 認証の所要時間は含まない。テストは `node --test tools/__tests__/compare-login-lcp.test.mjs` で実行する。
