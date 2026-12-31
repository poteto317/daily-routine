# デイリールーティン管理アプリ

**デモ**: https://daily-routine-murex.vercel.app/

日々のルーティン、ライフログ、作業記録を Web 版（PWA）、[Android 版](android/README.md)、[iPhone・iPad 版](ios/README.md) で管理できます。

Web 版は Next.js 16 App Router、TypeScript、Tailwind CSS v4 を使います。Android 版は Kotlin と Jetpack Compose、iOS 版は SwiftUI で実装し、認証と同期には共通の Firebase プロジェクトを使います。

無料の Apple Account で iPhone・iPad に導入する場合は、[端末版の手順](ios/README.md#端末版をインストールする)を参照してください。端末版はログイン不要で、記録を端末内に保存します。

詳細なセットアップや開発ルールは [docs/](./docs/) を参照してください。

## 概要

- ルーティン管理を中心に、統計、カレンダー、ポモドーロ、作業記録、家計簿、食事、体重、日記などを 1 つのアプリで扱います。
- Firebase 匿名認証と Firestore を使った同期に対応しています。
- PWA と Service Worker により、インストール、通知、オフラインキャッシュに対応しています。
- 通知用の `public/firebase-messaging-sw.js` は固定ファイルではなく、実行時に環境変数から自動生成されます。

## 主な機能

### コア機能

- **ルーティン管理** — 作成・編集・削除、曜日別・祝日別の表示制御、時刻順表示、カテゴリ分類、週1〜7回の目標設定
- **達成カレンダー・統計** — 日次達成履歴、週次・月次・カテゴリ別レポート、週間目標の進捗と現在・最長ストリーク
- **プリセット管理** — ルーティンをセットとして保存し曜日単位で一括適用
- **Todo リスト・管理** — 複数リスト管理、階層インデント（0〜3段階）、背景色設定、カテゴリ分類、完了切り替え

### ライフログ・生産性

運動記録（筋トレ・ランニング・種目マスター管理） / 家計簿 / ジャーナル / 業務日誌 / 食事記録 / 体重記録 / 天気表示 / ポモドーロタイマー / 作業トラッカー

### システム

Firebase 匿名認証 / Firestore 同期（スナップショット履歴・復元対応） / 報告・問い合わせ（スクラムかんばん自動起票） / API キー管理（設定画面） / AI エージェント REST API / PWA インストール / 通知 / テーマ切り替え / JSON インポート・エクスポート / アカウント管理

## 技術スタック

- Next.js 16.4.6
- React 19.2.3
- TypeScript 5
- Tailwind CSS v4
- Firebase Web SDK 12.8.0
- Firebase Cloud Functions (Node.js 24)
- Jest + React Testing Library
- Chart.js / react-chartjs-2
- Workbox（`workbox-webpack-plugin` による Service Worker 生成）

## セットアップ

初めて参加する場合の読み方は [docs/01-getting-started/ONBOARDING.md](./docs/01-getting-started/ONBOARDING.md) も参照してください。

### 前提環境

- Node.js 22 または 24（CI はこの 2 つで検証しています。`.nvmrc` の推奨は 24）
- npm 最新版を推奨（`npm -v` で確認）
- Firebase Functions は `firebase-functions/package.json` で Node 24 を指定

ローカルで警告が出ても、フロントエンド開発や verify が通るなら即問題になるわけではありません。ただし Functions の本番実行環境は Node 24 前提です。

### 1. インストール

```bash
git clone https://github.com/poteto317/daily-routine.git
cd daily-routine
nvm use   # .nvmrc の Node 24 を使う（任意だが推奨）
npm install
npm install --prefix firebase-functions
```

`.env.local` はリポジトリ直下に置き、Git 管理しません（`.gitignore` の `.env*`）。生成される `public/firebase-messaging-sw.js` もコミットしないでください。

### 2. 最短: Firebase なしで動かす

Firebase プロジェクトが無くても、ローカル擬似認証で画面を一通り動かせます。

```bash
# 既に .env.local がある場合は上書きしない（L-072）
cp -n .env.local.example .env.local
```

`.env.local` を開き、次を設定します。

1. `NEXT_PUBLIC_ENABLE_LOCAL_AUTH=true`
2. `NEXT_PUBLIC_FIREBASE_API_KEY`・`NEXT_PUBLIC_FIREBASE_PROJECT_ID`・`NEXT_PUBLIC_FIREBASE_APP_ID` の値を**空にする**

`your-api-key` などのプレースホルダが残っていると Firebase 設定済みとみなされ、ローカル擬似認証は使われません（`src/lib/firebase-modules/config.ts` の `isFirebaseConfigured`）。

ローカル擬似認証が有効になるのは、次の 3 つがそろったときだけです（`src/features/auth/storage.ts` の `isLocalAuthEnabled` と `src/services/localAuthService.ts` の `shouldUseLocalAuth`）。

- `NEXT_PUBLIC_ENABLE_LOCAL_AUTH` が `"true"`（既定値は `false`）
- Firebase が未設定（API キー・プロジェクト ID・アプリ ID のどれかが空。設定済みならこのフラグは無視され、Firebase 認証を使います）
- ブラウザのホスト名が `localhost` / `127.0.0.1` / `::1`

判定は `NODE_ENV` ではなくホスト名で行うため、本番ビルド（`npm start`）でも localhost で開けば有効になります。公開 URL からは有効になりません。共有の開発環境や staging・プレビューでは有効化しないでください。

```bash
npm run dev
```

`npm run dev` の前に `generate:fcm-sw` が自動実行され、`.env.local` の内容から `public/firebase-messaging-sw.js` が生成されます。ブラウザで `http://localhost:3000` を開き、「匿名」または「テストアカウント」でログインします。データはブラウザの localStorage に保存されます。クラウド同期・通知・不具合報告など Firebase を使う機能は動きません。

### 3. Firebase を使う場合

同期・通知・不具合報告などを確かめるときは、`.env.local` に Firebase の値を入れ、`NEXT_PUBLIC_ENABLE_LOCAL_AUTH` は `false` のままで構いません（Firebase 設定済みならローカル認証フラグは無視されます）。

```env
NEXT_PUBLIC_ENABLE_LOCAL_AUTH=false
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_VAPID_KEY=
# App Check の登録方式に対応する公開サイトキーを一方だけ指定
NEXT_PUBLIC_FIREBASE_APPCHECK_ENTERPRISE_SITE_KEY=
NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY=
NEXT_PUBLIC_FUNCTIONS_URL=
# 不具合報告の画像添付（画像系の Cloud Functions を再開したときだけ true）
NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=
```

最低限、次を有効化してください。

- Authentication の匿名認証
- Firestore Database
- Cloud Messaging（通知を使う場合）
- Cloud Functions（通知同期・不具合報告・エージェント API・写真の読み取りを使う場合）

[App Check](./docs/02-development/app-check.md) は reCAPTCHA Enterprise なら `NEXT_PUBLIC_FIREBASE_APPCHECK_ENTERPRISE_SITE_KEY`、v3 なら `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` を使います。両方に値がある場合は Enterprise が優先されます。

[レシートの読み取り](./firebase-functions/README.md#レシートの読み取り)には非匿名ログイン、App Check、`scanBudgetReceipt` のデプロイが必要です。Claude 用の `BUDGET_RECEIPT_API_KEY` はサーバーの Secret Manager だけに登録します。

手順のチェックリストは [docs/01-getting-started/SETUP_CHECKLIST.md](./docs/01-getting-started/SETUP_CHECKLIST.md)、同期の詳細は [docs/01-getting-started/SYNC_SETUP.md](./docs/01-getting-started/SYNC_SETUP.md) を参照してください。

## Firebase Service Worker の扱い

- `public/firebase-messaging-sw.template.js` をリポジトリで管理します。
- `public/firebase-messaging-sw.js` は生成物であり、Git 管理しません。
- `npm run dev`、`npm run build`、`npm start` のたびに自動生成されます。
- Firebase の環境変数が未設定でもアプリ自体は起動できますが、FCM を使う通知機能は無効になります。

公開リポジトリに実プロジェクトの Firebase 値を残さないための設計です。

## よく使うコマンド

```bash
npm run dev
npm run build
npm start
npm run lint
npm run typecheck
npm run typecheck:functions
npm run test -- --runInBand
npm run test:tools
npm run verify:fast
npm run verify
npm run storybook
npm run test:e2e
```

`npm run verify` は以下を順に実行します（1〜7 は `npm run verify:fast` と同じ）。

1. Tailwind shorthand チェック
2. ESLint
3. TypeScript 型検査（本体 + テスト用 tsconfig）
4. Cloud Functions の TypeScript 型検査
5. Jest（`--runInBand`）
6. 家計簿の日付境界テスト（`TZ=UTC`）
7. 補助スクリプトのテスト（`npm run test:tools`）
8. Next.js production build
9. CSP の nonce の検査
10. Service Worker のプリキャッシュの検査

## テスト

- テストフレームワークは Jest + React Testing Library です。
- 各機能のテストは `src/**/__tests__/` にあります。Cloud Functions のテストは `firebase-functions/src/**/__tests__/`、補助スクリプトのテストは `tools/__tests__/` にあります。`.test.ts` は `npm test` でまとめて実行され、`.test.mjs`（Node.js のテストランナーを使うもの）は `npm run test:tools` で実行します。
- ブラウザ操作の E2E テストは Playwright（`e2e/`）で実行できます。
- CI 相当の確認は `npm run verify` を使ってください。

```bash
npm run test:watch
npm run test:ci
npm run test:e2e
```

## データと同期

- 各機能のローカル保存は feature 単位の `storage.ts` に集約しています。
- ルーティンを含む全機能データは Firestore クラウド同期に対応しています。
- 設定画面やヘッダー操作から手動同期（アップロード／ダウンロード）が可能です。
- Firestore 上に最新5件の同期スナップショットが保存され、「同期履歴管理」画面から過去のスナップショットへ復元できます。
- 匿名認証のため、ブラウザストレージを消すと別ユーザーとして扱われます。

## デプロイ

### フロントエンド

```bash
vercel --prod
```

デプロイした後、開いたままの画面やインストール済みのアプリは、次に表示したときに新しい版を検知します。まだ操作していない画面は自動で切り替わり、操作した画面には「更新」のボタンが出ます。再インストールは要りません。

スマホでは **メニュー → 設定 → 現在のバージョン** で、今開いている画面のビルド ID と確認結果を見られます。設定を開くと公開中の版と照合します。「更新を確認」で何度でも確認でき、確認だけで入力やタイマーが消えることはありません。

- 「最新版です」と表示されたら、そのまま使えます。
- 「新しいバージョンがあります」と表示されたら、入力や計測を終えてから画面下の「更新」を押します。「あとで」で閉じた案内は「更新を確認」で再表示できます。
- 確認に失敗したら、通信状態を確かめて「更新を確認」を押します。

HTML を作る関数は東京（`hnd1`）で動きます。地域は `vercel.json` の `regions` で指定していて、Vercel の管理画面の設定より優先されます。デプロイした後に次を実行し、`x-vercel-id` が `hnd1::hnd1` で始まることを確かめます。

```bash
curl -sI https://daily-routine-murex.vercel.app/ | grep -i x-vercel-id
```

左が要求を受けた地域、次が関数の動いた地域です（日本以外から実行すると左は変わります）。次が `hnd1` でなければ、デプロイしたフォルダの `vercel.json` に `regions` があるかを確かめて、デプロイし直します。違っていても表示が遅くなるだけで、機能は変わりません。

### Cloud Functions

既存環境の通知同期を更新する場合は、[既存環境の切り替え](firebase-functions/README.md#既存環境の切り替え) の順に公開してください。

```bash
cd firebase-functions
npm run build
cd ..
firebase deploy --only functions
```

Firestore ルールは [アカウント管理者の棚卸しと初期設定](docs/01-getting-started/SETUP_CHECKLIST.md#アカウント管理者の棚卸しと初期設定) に従って公開してください。

## ディレクトリ構成

```text
daily-routine/
├── docs/                  # セットアップ、開発、テスト、仕様ドキュメント
├── firebase-functions/    # Firebase Cloud Functions (Node.js 24)
├── public/                # PWA マニフェスト、アイコン、SW テンプレート
├── src/
│   ├── app/               # Next.js App Router
│   ├── components/        # 共通 UI コンポーネント
│   ├── config/            # 設定定数
│   ├── features/          # 機能別モジュール
│   ├── hooks/             # 共有フック
│   ├── layouts/           # レイアウト関連
│   ├── lib/               # Firebase、祝日、共通ユーティリティ
│   ├── service-worker/    # 追加の Service Worker 関連コード
│   ├── services/          # 認証サービスなど
│   └── types/             # 型定義
├── tools/                 # 補助スクリプト (SW 生成, アイコン等)
├── e2e/                   # Playwright E2E テスト
├── firestore.rules        # Firestore セキュリティルール
├── .env.local.example     # 環境変数テンプレート
├── firebase.json
├── next.config.ts
├── package.json
└── README.md
```

## 関連ドキュメント

- [docs/README.md](./docs/README.md)
- [docs/01-getting-started/ONBOARDING.md](./docs/01-getting-started/ONBOARDING.md) — 初めて参加する開発者向け
- [docs/01-getting-started/SETUP_CHECKLIST.md](./docs/01-getting-started/SETUP_CHECKLIST.md)
- [docs/01-getting-started/SYNC_SETUP.md](./docs/01-getting-started/SYNC_SETUP.md)
- [docs/02-development/architecture.md](./docs/02-development/architecture.md)
- [docs/02-development/coding-standards.md](./docs/02-development/coding-standards.md)
- [docs/02-development/storybook-guide.md](./docs/02-development/storybook-guide.md)
- [docs/03-testing/test-matrix.md](./docs/03-testing/test-matrix.md)
- [docs/04-reference/features.md](./docs/04-reference/features.md)

## 補足

- GitHub 公開時は `.env.local` と生成済み `public/firebase-messaging-sw.js` をコミットしないでください。
- ルーティン以外にも多くの feature module があり、実装は feature-based architecture で整理されています。
- 最新の運用手順は README より docs 側を優先してください。
