# Firebase Cloud Functions

デイリールーティン管理アプリのサーバーサイド処理を担当する Firebase Cloud Functions モジュールです。

## 概要

本ディレクトリの Cloud Functions は Node.js 24 環境で動作します。`src/index.ts` は次の表の先頭 6 関数をエクスポートします。`checkNotifications` は停止中です。画像付き報告用の末尾 3 関数は Storage バケットを整備するまでエクスポートせず、Web の画像添付も `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED` で無効にしています。[再開の手順](../docs/02-development/bug-report-secrets-config.md#切り替え)を参照してください。

| 関数名                          | 種別           | トリガー / エンドポイント                            | 主な役割                                          |
| ------------------------------- | -------------- | ---------------------------------------------------- | ------------------------------------------------- |
| `agentApi`                      | HTTPS          | （パス詳細は非公開）                                 | AI エージェント・外部ツール向け CRUD REST API     |
| `onBugReportCreated`            | Firestore      | `bugReports/{reportId}` 作成時                       | 報告・問い合わせをスクラムかんばんに自動起票      |
| `scanBudgetReceipt`             | Callable       | 非匿名ログインと App Check が必要                   | レシート 1 枚から支出候補を読み取る（Claude）     |
| `identifyWorkoutExercise`       | Callable       | 非匿名ログインと App Check が必要                   | 写真からの運動種目の判定（Claude）                |
| `syncRoutines`                  | HTTPS          | `/syncRoutines`                                      | クライアントの通知用ルーティンデータ同期受付      |
| `cleanupNotifications`          | スケジューラー | 毎日 00:00 JST (`0 0 * * *`)                         | 古い通知送信履歴と端末登録のクリーンアップ        |
| `checkNotifications`            | スケジューラー | 停止中（未エクスポート）                             | 通知時刻になったルーティンの FCM プッシュ通知配信 |
| `submitBugReportWithImages`     | Callable       | クライアントから呼び出し（今は未エクスポート）       | 画像付き報告の検証・予約・保存・Firestore 登録    |
| `cleanupExpiredBugReportImages` | スケジューラー | 15 分ごと（今は未エクスポート）                      | 期限切れの画像予約を最大 100 件回収               |
| `cleanupLateBugReportImage`     | Storage        | オブジェクト確定時（同バケット。今は未エクスポート） | 回収開始後に確定した画像を世代指定で削除          |

---

## レシートの読み取り

[Firebase App Check](../docs/02-development/app-check.md) を設定し、[Claude Console](https://platform.claude.com/settings/keys) で用意したレシート専用の API キーを Secret Manager に登録します。実行するディレクトリはリポジトリのルートです。キーはコマンド引数やフロントエンドの環境変数に入れず、対話入力します。

```sh
firebase functions:secrets:set BUDGET_RECEIPT_API_KEY --project <project-id>
firebase deploy --only functions:scanBudgetReceipt --project <project-id>
```

キーの有効期限は Claude Console で確認してください。期限前に新しい専用キーを発行し、上の 2 コマンドで Secret の更新とこの関数だけの再デプロイを行います。新しいバージョンが使われていることを架空のレシートで確認してから、旧キーを無効化します。

`none` を登録して再デプロイすると解析を停止できます。不具合報告・運動記録の `ANTHROPIC_API_KEY` とは独立しています。

- リージョンは `asia-northeast1`。入力は 2 MiB 以下の JPEG の Base64 と支出カテゴリ名（100 件、各 100 文字まで）です。写真とカテゴリ名を Claude に送ります。関数は写真・キー・応答本文をログや DB に記録しません。
- `budgetReceiptUsage` にはハッシュ化した利用者 ID ごとに JST の日付と回数だけを記録します。1 日 20 回まで、全利用者の合計（`_total` 文書）は 1 日 200 回までです。写真からの種目判定（`workoutPhotoUsage`）も同じ上限です。解析前に枠を消費し、実行後の失敗や中止でも戻しません。
- 応答は `date`、`amount`、`categoryIndex` を持つ候補、または対象外のときは `null` です。支出の保存は利用者の確認後にクライアントが行います。公開後の確認には個人情報を含まない架空のレシートを使用してください。

## ディレクトリ構成

```text
firebase-functions/
├── package.json               # Node.js 24 前提、依存関係
├── tsconfig.json              # TypeScript ビルド設定
└── src/
    ├── index.ts               # Cloud Functions エクスポートのエントリーポイント
    ├── firebase-init.ts       # Firebase Admin SDK の初期化
    ├── constants.ts           # 共通定数（祝日の曜日値、users / notificationSubscriptions / notifications_sent）
    ├── types.ts               # 共通型定義（通知で使う Routine）
    ├── agentApi/              # AI エージェント向け REST API
    │   ├── agentApi.ts        # HTTPS エンドポイント定義
    │   ├── handler.ts         # 認証 → ルーティング → 操作の実行 → 応答をつなぐ
    │   ├── authenticate.ts    # Bearer トークン認証・API キー検証
    │   ├── apiKey.ts          # API キー形式・ハッシュ計算
    │   ├── apiKeyLookup.ts    # Firestore apiKeys コレクション照会
    │   ├── bearerToken.ts     # Authorization ヘッダー解析
    │   ├── router.ts          # エンドポイントルーティング
    │   ├── executeOperation.ts# 操作ディスパッチャ（一覧は読み取りのみ、それ以外はトランザクションで書き込み）
    │   ├── errors.ts          # ApiError と共通エラー
    │   ├── errorResponse.ts   # エラーの JSON 応答への変換
    │   ├── firestoreDeps.ts   # ハンドラーが使う Firestore 依存の組み立て
    │   ├── syncWriter.ts      # users/{uid} の更新（トランザクション）
    │   ├── snapshotWriter.ts  # 更新後の同期スナップショット保存
    │   ├── operations/        # リソース別操作ロジック
    │   │   ├── index.ts       # リソース名と操作・許可クエリの対応表
    │   │   ├── budgetCollections.ts # 家計簿のカテゴリ・収入項目・支出項目
    │   │   ├── simpleCollection.ts  # 配列 1 つを CRUD する共通実装
    │   │   ├── expenses/      # 家計簿の支出記録
    │   │   ├── journal/       # ジャーナル
    │   │   ├── todo/          # Todo リスト・アイテム・カテゴリ
    │   │   └── workout/       # 運動種目・運動記録
    │   └── validation/        # 入力値の型・形式チェック（文字列・金額・日付・列挙値・クエリなど）
    ├── bugReport/             # 報告・問い合わせのかんばん起票
    │   ├── onBugReportCreated.ts # Firestore トリガーと Secret の宣言
    │   ├── handleBugReport.ts    # 最新の報告を読み直し、起票処理を実行して結果を記録する
    │   ├── processBugReport.ts   # 処理ロック → 画像解決 → 整形 → 起票 → 状態更新の手順
    │   ├── resolveReportImages.ts# Storage から添付画像を検証・取得し URL を発行する
    │   ├── storageImageStore.ts  # Cloud Storage アダプタ（15 分の V4 読み取り署名）
    │   ├── imageFormats.ts       # 報告画像の枚数・サイズの上限、ファイル名とフォルダの規則
    │   ├── draftIssueWithClaude.ts # Claude による Issue の整形（画像入力対応）
    │   ├── createScrumBoardItem.ts  # スクラムかんばん API の呼び出し
    │   ├── scrumBoardSession.ts     # スクラムかんばんのセッション Cookie 認証
    │   └── imageIntake/          # 画像付き報告の受付・予約・回収（今は未エクスポートの 3 関数）
    │       ├── imageReportFunctions.ts # Callable / 定期回収 / 遅延削除の定義
    │       ├── imageReservations.ts    # 保存枠の予約と提出
    │       ├── imageCleanup.ts         # 期限切れ・遅延確定画像の回収
    │       └── validateImageReport.ts  # 画像付き報告の入力検証
    ├── notifications.ts       # 通知チェックスケジューラー (毎分)
    ├── notificationCleanup.ts # 通知送信履歴と古い端末登録の定期クリーンアップ (毎日 00:00 JST)
    ├── notification-helpers/  # 通知対象の判定と FCM 送信・送信履歴の記録
    ├── cleanup-helpers/       # 削除の閾値日時の計算と送信履歴・古い端末登録の削除
    ├── auth/                  # 複数の関数で共有する匿名サインインの判定
    ├── images/                # 画像の形式判定（マジックナンバー）と base64 の検査
    ├── claude/                # Claude を使う機能で共有する定義（API キー・失敗の分類）
    ├── budgetReceipt/         # レシートの読み取りと支出候補の検証
    ├── workoutPhoto/          # 写真からの種目判定（入力検証・1 日の回数・Claude 呼び出し）
    ├── sync.ts                # 通知用ルーティン同期エンドポイント
    ├── sync-helpers/          # syncRoutines のリクエスト検証・CORS・保存・応答
    └── date-utils/            # 曜日・日本の祝日判定、通知判定用の現在時刻コンテキスト、日付の形式・実在の判定、JST への変換
```

テストは各ディレクトリの `__tests__/` にあり、ルートの `npm test` で一緒に実行されます。Firestore や FCM はモックやフェイク（`agentApi/__tests__/fakeFirestore.ts`）に置き換えて検証します。

---

## 関数詳細

### 1. `agentApi` (AI エージェント向け REST API)

- アプリの設定画面で発行した API キーで認証し、紐づくユーザーの同期データを操作する HTTPS 関数です。
- 公開リポジトリには操作手順や OpenAPI 定義を含めていません（実装は `src/agentApi/`）。
- キーは発行時に読み取り専用を選べます（`apiKeys` の `scope: "read"`）。読み取り専用キーは一覧取得だけでき、他の操作は 403 `read_only_key` になります。
- デプロイは **Functions → Firestore ルール** の順に行います。ルールを先に出すと、`scope` を見ない古い関数で読み取り専用キーが書き込めます。
- `scope` を判定しない版の関数へ戻すときは、先に読み取り専用キーを失効させます。

### 2. `onBugReportCreated` (スクラムかんばん自動起票)

- **トリガー**: `bugReports/{reportId}` ドキュメントの新規作成（Firestore `onCreate`）
- **動作フロー**:
  1. クライアントが作成した報告ドキュメント（`status: "pending"`）を検知
  2. 処理ロックを取得した後、添付画像（`images`）がある場合は Firebase Storage から取得してサイズ・マジックナンバー検証を行い、旧ダウンロードトークンを除去してから 15 分の V4 読み取り署名付き URL を発行する
  3. Claude（`claude-opus-5-5`）で Issue のタイトルと本文を整形（下記「Claude による整形」）。添付画像がある場合は画像も Claude に渡す
  4. Secret の認証情報でセッション Cookie 認証にログインし、daily-routine プロジェクトの「受付」列に起票してログアウト（添付画像は本文の `## スクリーンショット` 節にリンクを載せる）
  5. 成功時: ドキュメントを `status: "issued"`, `issueNumber`, `issueUrl`, `updatedAt` で更新
  6. 失敗時: `status: "error"`, `errorMessage` を記録。API のタイムアウトなどで作成結果を取得できない場合は、再起票の前に同じ時刻・報告者 uid のアイテムをかんばんで確認する
- **設定値**:
  - `SCRUM_BOARD_CREDENTIALS`（Secret）: セッション Cookie 認証に使う `ユーザー名:パスワード`
  - `SCRUM_BOARD_ORIGIN` と `SCRUM_BOARD_PROJECT_ID`: 起票先の HTTPS オリジンとプロジェクト ID
  - `ANTHROPIC_API_KEY`（Secret）: Claude による整形に使う Anthropic の API キー。Claude を使わない場合は `none` を登録する（Secret の値を変えたら関数の再デプロイが必要。Functions v2 はデプロイ時点の Secret のバージョンを使うため）。止め方・再開の仕方とトラブル対応は「6. Claude による整形の停止・再開とトラブル対応」を参照
  - 設定手順の詳細は `docs/02-development/bug-report-secrets-config.md` を参照
- **Claude による整形**:
  - 説明・再現手順・入力タイトル・画面の URL（および有効な添付画像）を Claude に渡し、要約したタイトル（`[アプリからの報告] ` を前置）と Markdown の本文を作る。uid や User-Agent は渡さない。環境情報と報告者 uid は今までどおり本文の末尾に付き、注記は「Claude で整形されました」になる
  - 画像つきの整形が失敗した場合は、画像なしで 1 回だけ再整形を試みる。それでも失敗した場合（または画像なしで失敗した場合）は、従来の内容で起票する。題名は `[アプリからの報告] ` を前置した入力タイトル（無ければ説明の先頭から作る）、本文は報告文そのまま（Claude 最大 45 秒 × 最大 2 回、かんばん API 最大 30 秒 + ログアウト最大 5 秒、関数のタイムアウトは 180 秒、メモリは 512MiB）
  - 関数ログの info `Bug report <id> processed: ... (projectId=..., content=<値>)` で結果が分かる。`content=claude` は整形できた、`content=fallback` は従来の内容で起票した（失敗、`none`、または説明が空白だけ）、`content=none` はスキップ・ロック取得失敗で整形を試みなかったことを表す（`content` は整形の結果だけを表す。起票の成否は `processed:` の値 `issued` / `error` / `skipped` で判断する）。失敗時は warn `Claude による整形に失敗したため従来の内容で起票します (<理由>)`（画像つき失敗時は `画像つきの整形に失敗したため画像なしで再整形します (<理由>)`）に理由が出る（API キー・報告本文・エラーメッセージ本文は出さない）。理由は API 呼び出しの失敗（`api_error(status=<HTTP ステータス>)`・`timeout`・`connection_error`）か、応答を採用できなかったこと（`refusal`: 拒否応答、`max_tokens`: 出力が上限で打ち切られた、`no_text_output`: テキストの出力が無い、`invalid_output`: JSON でない・形式が合わない、`empty_output`: タイトル（先頭の `[アプリからの報告]` を除く）か本文が空）のどれか。それ以外の例外は `unknown(<クラス名>)`（SDK の想定外のエラーは `parse_failed`）。理由ごとの対処は「6. Claude による整形の停止・再開とトラブル対応」を参照
  - 注意: 起票処理には日次上限がある（既定はプロジェクトごとに 1 日 50 回、同じ利用者はそのうち 5 回まで。処理開始時点の UTC 日付で集計し、日本時間の 09:00 に次の日の枠へ切り替わる）。上限超過は `status: "error"` と `errorCode: "quota_exceeded"` を残し、画像取得・整形・起票を省略する。超過した報告は翌日以降も自動では再処理されない。上限と画像の保存枠は `docs/02-development/bug-report-secrets-config.md` を参照。日次上限内でも、連投で Anthropic 側の月の利用上限を使い切ると、その後は従来の内容で起票される

### 3. 画像付き報告 (`submitBugReportWithImages`, `cleanupExpiredBugReportImages`, `cleanupLateBugReportImage`)

今はエクスポートしていません（Storage バケットが未整備のため）。Web の画像添付も `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED` で無効にしています。再開の手順（「切り替え」節）と、受付・保存枠・回収時刻の詳細は `docs/02-development/bug-report-secrets-config.md` を参照してください。

- **`submitBugReportWithImages`**: ログイン済みの Callable。本人の UID と画像の実サイズを確認し、保存枠を予約してから `bugReportManagedImages/{uid}/{reportId}/` に保存し、Firestore に報告を登録する。
- **`cleanupExpiredBugReportImages`**: 15 分ごとに、回収期限を過ぎた予約を最大 100 件処理する。未提出は予約から 1 時間、提出済みは提出から 30 日が経過すると回収対象になる。
- **`cleanupLateBugReportImage`**: 回収開始後などに Storage で確定した画像を、世代を指定して削除する。

### 4. 通知系関数 (`syncRoutines`, `checkNotifications`, `cleanupNotifications`)

- **`syncRoutines`**: `Authorization: Bearer <Firebase ID トークン>` を検証し、確認した UID の端末登録だけを更新する。FCM トークンのハッシュをキーに、`notificationSubscriptions` に所有者と配信設定を保存する。保存済みの所有者が異なるときは 403 を返す。利用者ごとの端末登録は 10 件まで。超える新規登録では、更新が最も古い登録を削除する。
- **`checkNotifications`**: 毎分起動し、`notificationSubscriptions` を読んで時刻・曜日が合うルーティンを通知する。個人同期を管理する `users/{uid}` は読まない。トークンやルーティンの必要項目が不正な登録、またはルーティンが空の登録はスキップし、後続の登録は続ける。読み取り値や検証エラーはログに残さない。通知本文は `"ルーティン名" の時間です`。関数ログにはルーティン名を出さず、診断用の `deliveryId` だけを残す。
- **`cleanupNotifications`**: 毎日午前0時 (JST) に実行され、`sentAt` が現在から 1 日より前の `notifications_sent` ドキュメントを 1 つのバッチでまとめて削除する。270 日更新の無い端末登録は、この関数で削除する。

---

## 開発とデプロイ

### 既存環境の切り替え

Firebase CLI は `--only` で関数を絞っても、同じコードベースの設定を解析します。通常のソースで公開する場合は、[Secret と起票先の設定](#4-secret-と起票先の設定) を事前に確認してください。対象外の Secret を変更せずに公開する必要がある場合は、検証済みソースを別の作業ディレクトリにコピーし、`syncRoutines` と `checkNotifications` だけをエクスポートする一時パッケージを作ります。初期化・グローバル設定と関数の実装は既存のエントリポイントと揃え、既存のコードベース、関数名、リージョンを使って以下の順に公開します。

1. Firebase プロジェクトと `NEXT_PUBLIC_FUNCTIONS_URL` が同じ環境を指すことを確認する。
2. `firebase deploy --only functions:syncRoutines --project <対象プロジェクトID>` を実行し、認証がないリクエストを保存せずに拒否することを確認する。
3. `firebase deploy --only functions:checkNotifications --project <対象プロジェクトID>` を実行し、更新版の Web アプリを公開する。
4. 通知許可済みの利用者は更新版を開き、Firebase にログインすると、本人の保存済みルーティンを端末ごとに再登録する。起動時に送信できる保存データがない場合、アプリからルーティンを編集して再同期する。

旧登録には確認済み UID がないため、専用コレクションへのコピーは行いません。切り替え中と端末の再登録まで、旧登録によるクラウド通知は停止します。旧レコードと個人の同期データはこの作業で削除しません。ロールバック時も認証なしの同期受付は公開しないでください。

### 1. 前提条件

- **Node.js**: 24（推奨）
- **Firebase プロジェクト**: Blaze プラン（従量課金）必須
- **Firebase CLI**: 最新版推奨（`npm install -g firebase-tools`）

### 2. インストールとビルド

```bash
cd firebase-functions
npm install
npm run build
```

### 3. デプロイ

先に「4. Secret と起票先の設定」の Secret 登録を行ってください。既存環境の通知同期を更新する場合は、[既存環境の切り替え](#既存環境の切り替え) の順に公開してください。

```bash
# ルートディレクトリから実行
firebase deploy --only functions

# または特定の関数のみデプロイ
firebase deploy --only functions:agentApi
firebase deploy --only functions:onBugReportCreated
firebase deploy --only functions:scanBudgetReceipt
firebase deploy --only functions:identifyWorkoutExercise
```

デプロイ後、表示された HTTPS URL をルートの `.env.local` の `NEXT_PUBLIC_FUNCTIONS_URL` に設定してください。

### 4. Secret と起票先の設定

全関数を公開する場合は、次の 3 つの Secret を事前に設定します。個別の公開では、対象の関数が使う Secret だけが必要です。未登録のまま非対話モードで公開すると失敗します。

```bash
firebase functions:secrets:set SCRUM_BOARD_CREDENTIALS
firebase functions:secrets:set ANTHROPIC_API_KEY
firebase functions:secrets:set BUDGET_RECEIPT_API_KEY
```

- `ANTHROPIC_API_KEY` は不具合報告の整形と運動記録の写真判定で使います。`none` を設定すると報告は元の内容で起票され、運動記録の写真判定は停止します。
- `BUDGET_RECEIPT_API_KEY` は [レシートの読み取り](#レシートの読み取り)専用です。読み取りを使わない場合は `none` を設定します。

Claude の月の利用額の上限（例: 100 ドル）は、アプリ側では管理せず、Anthropic Console のワークスペースの利用上限で設定します。上限に達すると API がエラーを返し、従来の内容で起票されます。

起票先の変更方法と Secret の値の形式は [Secret 設定手順](../docs/02-development/bug-report-secrets-config.md) を参照してください。

### 5. Claude による整形のデプロイ後の確認

実装時は API キーが無く実 API で確認していないため、デプロイ後に次を確認してください。

1. アプリの「報告・問い合わせ」から検証用の報告を 1 件送る
2. 「受付」列に作成されたアイテムのタイトルが要約（`[アプリからの報告] <要約>`）になり、本文末尾に「Claude で整形されました」の注記があることを確認する
3. `firebase functions:log --only onBugReportCreated` で info ログに `content=claude` が出ていることを確認する
4. 長めの報告（説明と再現手順がそれぞれ数百文字）と、入力上限近くの報告（説明と再現手順がそれぞれ約 2000 文字）でも `content=claude` になり、warn に `max_tokens` や `timeout` が出ないことを確認する。所要時間（Google Cloud コンソールの Cloud Run の該当サービスのリクエストログの latency、または関数ログの最初と最後の行の時刻の差）も控え、上限近くで 45 秒に近い場合は Claude のタイムアウト（`draftIssueWithClaude.ts`）の見直しを検討する
5. Secret の値を変えたら `firebase deploy --only functions:onBugReportCreated` で再デプロイしてから確認する。`ANTHROPIC_API_KEY` に `none` を登録した場合は `content=fallback` になり、warn は出ないことを確認する。無効なキーを登録した場合は `content=fallback` になり、warn に `api_error(status=401)` が出ることを確認する。warn の理由が `unknown(TypeError)` の場合は、登録したキーに全角文字や途中の改行が混ざっていないか確認する（ヘッダーを組み立てられず SDK が TypeError を投げるため）

### 6. Claude による整形の停止・再開とトラブル対応

整形を止めるとき・再開するとき:

1. 止める: `firebase functions:secrets:set ANTHROPIC_API_KEY` で `none` を登録し、`firebase deploy --only functions:onBugReportCreated` で再デプロイする。info ログが `content=fallback` になり、warn が出なくなれば止まっている。再デプロイせずにすぐ止めたい場合は、Anthropic Console で API キーを無効にする（warn は `api_error(status=401)` になり、従来の内容で起票される）
2. 再開する: `none` で止めた場合は、有効な API キーを登録して再デプロイする。Console でキーを無効にして止めた場合は、キーを有効に戻せば再デプロイなしで再開する。どちらも info ログが `content=claude` になることを確認する

warn の理由ごとの原因と対処（どの場合も Issue は従来の内容で作られる）:

| warn の理由                                                                          | 主な原因                                                               | 対処                                                                                                                                                                   |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api_error(status=400)`・`api_error(status=402)`                                     | 月の利用上限への到達・クレジット不足（想定内）、またはリクエストの誤り | Anthropic Console の Usage / Billing で上限やクレジットを確認する。上限到達なら翌月まで待つか上限を見直す。上限に余裕があるのに 400 が続く場合はリクエストの誤りを疑う |
| `api_error(status=401)`                                                              | API キーの誤り・無効化                                                 | 正しいキーを登録して再デプロイする                                                                                                                                     |
| `api_error(status=403)`                                                              | キーの権限・ワークスペースの設定                                       | Console でキーとワークスペースの権限を確認する                                                                                                                         |
| `api_error(status=404)`                                                              | モデルの廃止など                                                       | `draftIssueWithClaude.ts` のモデル ID を見直し、コードを変更してデプロイする                                                                                           |
| `api_error(status=429)`・`api_error(status=5xx)`（`529` を含む）・`connection_error` | レート制限・API の一時的な障害                                         | 一時的なものなら対応不要。続く場合は Anthropic のステータスページを確認する                                                                                            |
| `timeout`・`max_tokens`                                                              | 長い報告で時間・出力の上限を超えた                                     | 続く場合は Claude のタイムアウト（`CLAUDE_TIMEOUT_MS`）や `CLAUDE_MAX_TOKENS` を見直す。タイムアウトは関数の `timeoutSeconds` との関係がテストで確認される             |
| `refusal`・`invalid_output`・`no_text_output`・`empty_output`                        | 拒否応答や出力の乱れ                                                   | まれなら対応不要。続く場合はプロンプト（`buildDraftPrompt.ts`）を見直す                                                                                                |
| `unknown(TypeError)`                                                                 | 登録したキーに全角文字や途中の改行が混ざっている                       | キーを登録し直して再デプロイする                                                                                                                                       |
| `parse_failed`・その他の `unknown(<クラス名>)`                                       | SDK や実装の想定外のエラー                                             | まれなら対応不要。続く場合はログのクラス名と SDK のバージョンを手がかりに `describeDraftFailure.ts` と呼び出し側を調べる                                               |

---

## 関連ドキュメント

- [不具合報告機能設計書](../docs/02-development/bug-report-feature-plan.md)
- [スクラムかんばん・Claude の Secret 設定手順](../docs/02-development/bug-report-secrets-config.md)
- [クラウド同期セットアップ](../docs/01-getting-started/SYNC_SETUP.md)
