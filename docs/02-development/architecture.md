# システムアーキテクチャ設計書

本ドキュメントは、デイリールーティン管理アプリ全体のシステム構成、データフロー、オフライン同期モデル、およびセキュリティ設計を解説するアーキテクチャ設計書です。

---

## 1. システム全体構成

本アプリは、ブラウザ側で完結する**オフラインファーストなクライアントアーキテクチャ**を中心に、Firebase バックエンド（Authentication, Firestore, Cloud Functions）および AI エージェント API、スクラムかんばん API 連携が協調して動作します。

```mermaid
graph TD
  subgraph Client ["クライアント（ブラウザ / PWA）"]
    UI["Next.js 16 (React 19)<br/>App Router / Tailwind 4"]
    Storage[("LocalStorage<br/>（オフライン主ストレージ）")]
    SW["Service Worker (Workbox)<br/>アセット / ドキュメントキャッシュ"]
    FCM_SW["Firebase Messaging SW<br/>プッシュ通知受信"]
    UI <--> Storage
    SW -.-> UI
    FCM_SW -.-> UI
  end

  subgraph Firebase ["Firebase クラウドバックエンド"]
    Auth["Firebase Authentication<br/>（匿名 / メール / モック）"]
    Firestore[("Cloud Firestore<br/>users/{uid} / syncSnapshots<br/>notificationSubscriptions<br/>apiKeys / bugReports<br/>accountAdminGrants")]
    Functions["Cloud Functions (Node 24)<br/>agentApi / syncRoutines<br/>onBugReportCreated<br/>checkNotifications / cleanup<br/>画像受付・回収（今は未エクスポート）"]
  end

  subgraph External ["外部システム"]
    Agent["AI エージェント<br/>（Claude / Codex / スクリプト）"]
    ScrumBoard["スクラムかんばん API<br/>（「受付」列へ自動起票）"]
    Claude["Anthropic Claude API<br/>（報告・問い合わせの整形）"]
  end

  UI <-->|"手動アップロード/ダウンロード<br/>リアルタイム変更検知"| Firestore
  UI -->|"ユーザー認証"| Auth
  Agent -->|"Bearer APIキー (HTTPS)"| Functions
  Functions <-->|"同期データ更新 / APIキー照合"| Firestore
  Firestore -->|"onCreate トリガー"| Functions
  Functions -->|"アイテム作成"| ScrumBoard
  Functions -->|"報告・問い合わせの整形"| Claude
```

---

## 2. オフラインファースト & 同期モデル

### 2-1. データアクセスの基本原則

- **一次データソースは LocalStorage**:
  すべての機能（ルーティン、家計簿、ジャーナル、Todo、運動記録等）は、まず端末の LocalStorage を読み書きします。ネットワークが切断されている環境でも全機能が完全に利用可能です。
- **ユーザーごとのスコープ分離**:
  LocalStorage キーは `user:<uid>:<key>`（または未ログイン時のフォールバックキー / 共通設定キー）として管理され、同一ブラウザ上でのマルチアカウント利用時にもデータが混ざりません。ログイン時には未スコープの既存データから `user:<uid>:<key>` への自動移行（`migrateToUserStorage`）が実行されます。移行対象は `src/lib/storage/userDataKeys.ts` の `USER_DATA_KEYS`（各機能の `storageKeys.ts` から集約した 21 キー）です。`user:<uid>:_migrated` があっても、スコープ側にまだ無いキーは未スコープから複写します。
- **起動時は照会を待たずに表示**:
  Firebase Auth は、保存済みのログインがあっても、起動のたびにサーバーへの照会が終わるまでログイン状態を通知しません。前回ログインしていたユーザーの uid（`last-signed-in-uid`）が端末に残っていれば、`useAuth()` の `provisionalUid` としてそのユーザーのデータを使い、照会の前にホームを表示します（`src/hooks/provisionalUser.ts`、`AuthGuard`）。照会の結果が同じユーザーなら画面はそのまま続き、別のユーザーなら作り直し、未ログインならログイン画面になります。照会が終わるまで（`loading`）は、同期とログアウトは押せず、管理者用の画面と Firestore の読み書きは始まりません。記録はログアウトの操作と、照会の結果が未ログインのときに消えます。

### 2-2. クラウド同期フロー

```mermaid
sequenceDiagram
  autonumber
  actor User as ユーザー
  participant Client as アプリ (LocalStorage)
  participant FS as Cloud Firestore
  participant Snap as syncSnapshots

  Note over User,Client: 手動アップロード時
  User->>Client: 「クラウドにアップロード」実行
  Client->>Client: 全機能のデータを集約・シリアライズ
  Client->>FS: users/{uid} の上書きと、syncSnapshots/{id} への履歴の追加を 1 回の要求でまとめて保存
  Client-->>User: アップロード完了通知
  Client->>Snap: 5 件を超えた古い履歴を削除（完了の後。失敗したら次のアップロードで回収）

  Note over User,Client: 他端末・APIによる更新検知
  FS-->>Client: リアルタイムリスナーが lastModified 変化を検知
  Client-->>User: 「他の端末でデータが更新されています」バッジ表示

  Note over User,Client: 手動ダウンロード時
  User->>Client: 「クラウドからダウンロード」実行
  Client->>FS: users/{uid} をサーバーから取得（オフラインと分かっていれば失敗）
  Client->>Client: フィールド保護マージ（欠損保護・空配列尊重）
  Client->>Client: LocalStorage へ一括反映
  Client-->>User: 同期完了通知
```

### 2-3. データ保護・下位互換性設計

API や旧バージョンのアプリ、新機能追加時のデータ衝突を防ぐため、以下のデータ保護設計が組み込まれています。

1. **欠損フィールドの維持**:
   リモートの同期データに特定フィールド（例: 新機能の `workoutExercises`）が存在しない場合、ローカルに存在する既存データを消さずに維持します。
2. **明示的な空配列の尊重**:
   ユーザーが意図して全アイテムを削除した場合（配列の長さが 0）、欠損とは区別して空配列として正しく同期・反映します。
3. **当日進捗の保護 (`dailyProgress`)**:
   当日のチェック状況は null で上書きされないよう保護し、チェック状態の意図しないリセットを防ぎます。
4. **自動スナップショット保持**:
   アップロードおよび API による変更が行われるたびに、`syncSnapshots` コレクションに直近最大 5 件の履歴が自動保持され、ヘッダーメニューの「同期履歴管理」画面から過去の状態へワンクリック復元できます。

### 2-4. クライアント耐障害性（ストレージ書き込み失敗の検知と復旧）

LocalStorage の容量制限（QuotaExceededError）やブラウザのプライベートモード等の保存障害に対し、サイレント障害を防ぐフェイルセーフ設計を採用しています。

- **イベント駆動通知**: ストレージモジュールが保存失敗時に `storage-write-failed` イベントを発火。
- **UI 表示 (`StorageWriteFailureBanner`)**: ヘッダー操作を邪魔しない画面下部（`fixed bottom-0`）に警告を表示し、不要な記録の削除や設定変更を案内。
- **再入防止 & 再送機構**: リスナー内の書き込み失敗ループを防ぐ再入ガードと、初回マウント時の取りこぼしを防ぐ再送キャッシュを実装。
- **イベントの型**: `storage-write-failed`（`storageWriteFailureEvent.ts`）は、発火する側のモジュールで `WindowEventMap` に `CustomEvent<…>` の型を宣言しています。`window.addEventListener` のリスナーは `detail` の型をキャストなしで受け取れます。
- **同期状態の共有**: 同期状態は zustand のストア（`src/features/sync/sync/statusStore.ts`）で配っています。保存先は localStorage のままで、ストアは画面向けの写しです。ヘッダーは `subscribeSyncStatus` と `getSyncStatusSnapshot` を `useSyncExternalStore` で、設定画面は `useSyncStatus` で読みます。以前の `sync-status-changed` イベントは、issue #6 の試作（PR #113）で廃止しました。

### 2-5. 日時・タイムゾーン処理とデータマイグレーション基盤

習慣管理・日次記録において日付のズレは重大なデータ不整合となるため、以下の原則を徹底しています。

- **日本標準時（JST / Asia/Tokyo）への統一**:
  クライアントの履歴キー（`daily-history`, `weight-history`, `meal-history` 等）および Cloud Functions（毎分通知・午前0時クリーンアップ）はすべて JST 基準で一貫して算出・判定されます。家計簿の「今日」判定・新規保存の日付キー・0 円ルールも JST（`getTodayString` / `useJstTodayKey`）に揃えます。日記の「今日」（見出し・既定の日付・未来日の判定）も同じです。既存の `Expense.date` と日記の日付の一括 remap は行わず、非 JST 端末で過去に書いたキーが 1 日ずれる可能性は既知とします（厳密移行は別対応）。
- **マイグレーション基盤 (`runOncePerUser`)**:
  過去のバージョンで UTC 基準で保存されていた日付キーを JST へ自動補正する処理（`migrateDateKeys`）を、ユーザーごとに初回ログイン時のみ安全に 1 度だけ実行するマーカー管理を実装しています（対象は weight / meal 等。家計簿の支出日付と日記の日付は上記のとおり remap しません）。

---

## 3. レイヤードアーキテクチャ & ディレクトリ責務

フロントエンドは単一責任の原則（SRP）と ViewModel パターンに基づき、疎結合に設計されています。

### 3-1. 責務の分類

| レイヤー           | ディレクトリ                | 役割と責務                                                                                                                                                                                                                                                                                                                                                                                                                     |
| :----------------- | :-------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **App**            | `src/app/`                  | URL パスとルーティングのエントリーポイント。画面の組み立てのみを行いロジックを持たない。公開中の版を返す `api/version` もここに置く。                                                                                                                                                                                                                                                                                          |
| **Layouts**        | `src/layouts/`              | ヘッダー・ナビゲーション・サイドバーなど、ページをまたぐ外殻の配置。                                                                                                                                                                                                                                                                                                                                                           |
| **Features**       | `src/features/{feature}/`   | ドメインごとのビジネスロジック、状態管理フック、UI、ストレージ操作を凝集（Co-location）。                                                                                                                                                                                                                                                                                                                                      |
| **Components**     | `src/components/`           | ドメイン知識を持たない汎用 UI 部品（`CardPanel`, `ToggleSwitch`, `ProgressBar`, `LoadingIndicator`, `ErrorAlert`, `FieldGroup`, `LabeledField`, `PeriodNavButton` 等）と、ルートで使う `ClientProviders`・`RootErrorBoundary`・保存失敗バナー。                                                                                                                                                                                |
| **Hooks**          | `src/hooks/`                | 画面をまたいで使うフック。汎用 UI フック（`useCloseOnEscape`, `useLongPress`, `useBodyScrollLock`, `useDismissKeyboardOnSubmit`, `useFormOpenAutoFocus`, `useFocusFallbackOnRemove`, `useCategoryNameEditing`, `useSortableListSensors`）と、ヘッダーのメニュー・同期操作、認証状態と同期の購読、ルーティン通知の予約、保存失敗の購読（`useStorageWriteFailure`）、PWA の導入・Service Worker 登録の起動、テーマ適用のフック。 |
| **Lib**            | `src/lib/`                  | Firebase の初期化と Auth/Firestore/Messaging の取得（`firebase-modules/`）、LocalStorage の読み書き基盤（`storage/`）、Service Worker の登録（`serviceWorkerRegistration.ts`）、祝日判定、日付キーの判定（`dateKey.ts`、`isDay.ts`）と移行、暦月の計算（`calendarMonth.ts`）、日付の表示（`formatDateWithWeekday.ts`）、並べ替えの移動範囲の制限（`restrictToSortableListBounds.ts`）、IME 判定などの共通処理。                |
| **Services**       | `src/services/`             | 認証サービス（`authService.ts`）とローカル擬似認証（`localAuthService.ts`）。                                                                                                                                                                                                                                                                                                                                                  |
| **Config / Types** | `src/config/`, `src/types/` | アプリ設定の定数と、ルーティンなど複数機能で共有する型定義。                                                                                                                                                                                                                                                                                                                                                                   |

> 注意: `src/lib/` は規約の依存ルールに挙がっていませんが、`src/lib/storage/exports/` の `routine.ts` と `settings.ts`（読み取りの再公開）、`src/lib/storage/` の `userDataKeys.ts` と `core-modules/userScope.ts`（保存キー）が `@/features/*` を参照しています。

### 3-2. Feature ディレクトリの内部構成

各 feature ディレクトリは以下のように責務を分離しています：

```
src/features/{feature-name}/
├── components/          # この機能専用のプレゼンテーショナルコンポーネント
├── locales/
│   └── ja.json          # 日本語テキスト定数（ViewModel パターン）
├── helpers.ts           # 状態を持たない純粋な計算・フォーマット関数
├── storage*.ts          # LocalStorage への読み書き操作
├── use*State.ts         # 状態管理・副作用・ユーザー操作のカスタムフック
├── types.ts             # ドメインモデル・インターフェース定義
└── index.ts             # 外部に公開する公開インターフェース
```

### 3-3. SPA 画面切り替えと動的コード分割

本アプリはルートページ（`src/app/page.tsx`）が起点となり、`PageLayout` および `pageComponentResolver.ts` により `PageType`（全24画面）を切り替える SPA アーキテクチャを採用しています。

- **動的インポート (`import()`)**: 各機能ページ（`BudgetPage`, `JournalPage`, `WorkoutTrackerPage` 等）は `pageLoaders.ts` で遅延読み込みされ、初期バンドルサイズを大幅に削減。
- **ナビゲーションと履歴管理**: 画面遷移は React の状態（`currentPage`）と `NavigationContext` 経由で伝播し、最後に開いた画面は LocalStorage の `currentPage` キーに永続化されてリロード時にも復元されます。

### 3-4. 共通基盤モジュール（`src/lib/`）

**Firebase（`src/lib/firebase-modules/`、公開窓口は `src/lib/firebase.ts`）**

| ファイル             | 役割                                                                                                                                                                                                                                                         |
| :------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `config.ts`          | 環境変数から Firebase の設定を作る。API キー・プロジェクト ID・アプリ ID がそろったときだけ `isFirebaseConfigured` が true になる。                                                                                                                          |
| `initialize.ts`      | 設定済みなら App を初期化する（既にあれば再利用）。ブラウザでは Auth も初期化し（スマホと Safari の起動を待たせないよう、ポップアップ認証用の resolver は渡さない。保存先の順は `getAuth` と同じにする）。Messaging は読み込まない（`messagingLoader.ts`）。 |
| `state.ts`           | 初期化した App・Auth・Firestore を保持する。                                                                                                                                                                                                                 |
| `auth.ts`            | `getSignedInUser`（起動時の照会を待ってログイン中のユーザーを返す。未ログインならエラーにし、匿名ログインはしない）と `getAuthInstance`。設定不足・未初期化・サーバー側での呼び出しは `FirebaseError` にする。                                               |
| `firestore.ts`       | `getFirestoreInstance`。未初期化なら `FirebaseError`（`firestore-not-available`）。                                                                                                                                                                          |
| `messaging.ts`       | FCM トークンの取得と削除。                                                                                                                                                                                                                                   |
| `messagingLoader.ts` | 通知を使うときに初めて Messaging のコードを読み込み、対応ブラウザでだけ初期化する。初期化は 1 回だけで、失敗したら次に使うときにやり直す。                                                                                                                   |

**通信の時間切れ（`src/lib/`）**

| ファイル                  | 役割                                                                                                                                                                                                                                                                                           |
| :------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `withTimeout.ts`          | `withTimeout`。操作に時間の上限（`OPERATION_TIMEOUT_MS`、30 秒）を付け、過ぎたら `TimeoutError` で失敗にする。渡した `signal` を中止するので、処理は次の通信や端末への保存の前に `throwIfAborted()` で確かめる。                                                                               |
| `firestoreDirectWrite.ts` | `writeDirectly`。Firestore へ、端末の待ち行列に入らないトランザクション（試行 1 回）で書く。オフラインなら失敗し、失敗と表示した後につながっても自動では送られない。応答が無ければ SDK が 1 要求 15 秒で打ち切る。`readDirectly` は、購読やキャッシュを通さずにサーバーの今の内容を 1 件読む。 |

アップロード・履歴の操作・API キー・画像なしの不具合報告の書き込みがこの形です。読み取りも `getDocsFromServer` / `getDocFromServer` で、サーバーから行います。アップロードは、`writeBatch` より送信量が少ない（JSON を URL エンコードしない）ことも、この形にする理由です。クラウド同期で待ち行列に入る書き込みは、裏で行う履歴の整理だけです（アカウント管理の書き込みも待ち行列に入ります）。

トランザクションの書き込みは端末のキャッシュに反映されず、購読中の `users/{uid}` の `getDocFromServer` は、購読が最後に受け取った内容を返します。そのため、アップロードの前に控えを取り（`src/features/sync/sync/pendingUploadEcho.ts`）、ダウンロードで読んだ内容が控えと違うときだけ `readDirectly` で読み直します。控えは、購読に同じ内容が届いたら消します。

画像付きの不具合報告の上限は 180 秒です。

**LocalStorage 基盤（`src/lib/storage/core-modules/`）**

| ファイル                      | 役割                                                                                                                                                                                                       |
| :---------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `userScope.ts`                | ログイン中のユーザーごとにキーを分ける（`user:{uid}:{key}`）。ログイン前のデータをユーザー別キーへ複写する（対象は `src/lib/storage/userDataKeys.ts`。2-1 節。`_migrated` 後もスコープに無いキーは複写）。 |
| `storageWrite.ts`             | `runStorageWrite`。書き込みの例外を投げずに保存失敗の通知へ変える（2-4 節）。                                                                                                                              |
| `storageWriteFailureEvent.ts` | 保存失敗を `storage-write-failed` イベントで通知する。リスナーが張られる前の失敗は直近 1 件を保持して再送する。                                                                                            |
| `localDataUpdatedAt.ts`       | ローカルデータの最終更新時刻を保存・取得する。保存時に `local-data-updated-at-changed` イベントを出し、読み取れない値や例外は 0 として扱う。                                                               |
| `writeLocalDataUpdatedAt.ts`  | 更新時刻のキーとイベント名を持ち、書き込みとイベントの送出だけを行う。例外はそのまま投げる。`userScope.ts` の移行からも使う。                                                                              |
| `localChangeGeneration.ts`    | ローカル変更のたびに変わる値（変更の世代）と、同期済みの世代を読み書きする。`markLocalDataChanged` は世代と更新時刻を進める。                                                                              |
| `writeChangeGeneration.ts`    | 新しい世代を書く。失敗したら同期済みの世代を消して未同期の側に倒す。`userScope.ts` の移行からも使う。                                                                                                      |

サーバー側（`window` が無い環境）では、Firebase は App だけを初期化し、Auth・Firestore の取得は `FirebaseError` になります。LocalStorage 基盤は読み書きせずに終わります（`runStorageWrite` は false、`getLocalDataUpdatedAt` は 0 を返す）。

クラウド同期の「ローカルに変更あり」は、更新時刻がリモートより新しい場合に限り、経路ごとに次のもので判定します。

- ローカルの保存後（`refreshSyncStatusFromStoredRemote`）: 変更の世代が同期済みの世代と違うか。全データのハッシュは計算しません。
- クラウドの監視と最新同期（`setSyncStatusFromComparison`）: 全同期データのハッシュが同期時と違うか。結果は同期済みの世代（一致なら比較前の世代、それ以外は `dirty`）に残します。

### 3-5. 責務ごとに分けたモジュール

公開している関数の名前・引数・戻り値はそのままにして、中身を責務ごとのファイルに分けたモジュールです。呼び出し側は原則として公開窓口のファイルから import します（ルーティンの移行関数は下の表のとおり直接 import します）。

**認証サービス（`src/services/`、公開窓口は `authService.ts`）**

| ファイル              | 役割                                                                                                                                                                                                                                                                                                                  |
| :-------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `authService.ts`      | ログイン・サインアップ・ログアウト・匿名ログイン・テストアカウントでのログイン。Firebase が未設定で、ローカル擬似認証も使えないとき、メール系は「Firebase 未設定」、匿名は「クラウド機能未設定」の文言でエラーにする。テストアカウントはローカル擬似認証専用で、それ以外では Firebase を呼ばずにエラーにする。        |
| `localAuthService.ts` | 開発用のローカル擬似認証。Firebase 未設定かつローカル認証が有効なとき（`shouldUseLocalAuth`）だけ使う。メールアドレスから uid（`local-user-…` / `local-test-…` / `local-anonymous`）を作り、`local-dev-auth-user` に保存する。`getLocalAuthUser` と `subscribeLocalAuthUser` は `authService.ts` から再公開している。 |

**同期スナップショット（`src/features/sync/sync/`、公開窓口は `snapshots.ts`）**

| ファイル                | 役割                                                                                                                                                                                                                                                                                                                      |
| :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `snapshots.ts`          | 履歴の整理（最大 5 件を超える古いものを、アップロードの完了後に削除）・一覧・復元・削除の手順。最新の履歴を削除したときは、次に新しい履歴を最新の同期データ `users/{uid}` にする（次が無ければ `users/{uid}` も削除する）。一覧を取った後に `users/{uid}` が更新されていたら、`users/{uid}` には触らない。                |
| `snapshotStore.ts`      | Firestore への書き込みと履歴の読み取りを行う。履歴 `users/{uid}/syncSnapshots/{id}` の一覧（新しい順）・1 件取得・削除、最新の履歴の削除と `users/{uid}` の差し替えを 1 つのトランザクションで行う処理と、アップロード時に両方を 1 回の要求でまとめて書く処理。                                                           |
| `syncRefs.ts`           | `users/{uid}`、履歴、月別履歴の Firestore の参照を作る。                                                                                                                                                                                                                                                                  |
| `dailyHistoryRead.ts`   | 月別に分けた日別履歴を読み、1 つにまとめる。                                                                                                                                                                                                                                                                              |
| `dailyHistoryFormat.ts` | 日別履歴を月別に分ける・まとめる、保存する形を作る、消す月を決める。                                                                                                                                                                                                                                                      |
| `pendingUploadEcho.ts`  | 購読にまだ届いていないアップロードの控え。ダウンロードが、購読の古い内容を端末に書き戻さないために使う。                                                                                                                                                                                                                  |
| `readLatestSyncDoc.ts`  | ダウンロードで `users/{uid}` を読む。購読が古い内容を返したら読み直す。                                                                                                                                                                                                                                                   |
| `uploadError.ts`        | アップロードの通信の失敗を、画面に出す文言のエラーに変える。                                                                                                                                                                                                                                                              |
| `snapshotTaskStatus.ts` | `runSnapshotTask`。操作の間は同期中の状態にし、成功したら同期中を解除（復元では変更ありの表示も解除）、失敗したらエラー文言を同期状態に残して操作ごとのコード（`snapshot-list-failed` など）の `FirebaseError` を投げる。30 秒で終わらなければ失敗にし、コードは `sync-timeout`（`isSnapshotTaskTimeout` で判定）になる。 |

**ルーティンのグループ修復（`src/features/routine/hooks/`、修復の入口は `routineGroupRepairModel.ts`）**

起動時の初期化（`routineLifecycleState.ts`）で、保存済みのルーティンを「曜日ごとに 1 件、同じ設定のものは `groupId` でまとめる」形に整えます。

| ファイル                           | 役割                                                                                                                                                                                                                                                                     |
| :--------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `routineGroupRepairModel.ts`       | `repairCorruptedGroupRoutines` と、`groupId` ごとにまとめる `groupRoutinesByGroupId`。汚染されたグループが 1 つでもあれば全グループを作り直し、全体の `sortOrder` を振り直す。汚染が無ければ受け取った配列をそのまま返す（呼び出し側は参照の比較で保存の要否を決める）。 |
| `routineGroupMultiDayMigration.ts` | `migrateMultiDayRoutinesWithGroup`。1 件で複数曜日を持つ旧形式を曜日ごとに分ける（`routineLifecycleState.ts` が直接 import する）。                                                                                                                                      |
| `routineGroupCorruption.ts`        | 汚染の判定（複数曜日を持つメンバーがいる、または同じ曜日のメンバーが重複している）。                                                                                                                                                                                     |
| `routineGroupDayRepair.ts`         | 1 グループを曜日ごとに 1 件へ作り直す。今日完了済みのメンバーを優先して残し、空いた曜日には複数曜日メンバーの id と作成日時を再利用する。足りなければ新しい id で作る。                                                                                                  |

`sortOrder` が同じときに id の昇順で並べる比較関数 `compareBySortOrderThenId` は `routineOrderModel.ts` にあります。

---

## 4. AI エージェント API アーキテクチャ

AI エージェント（Claude / Codex / スクリプト）から家計簿・ジャーナル・Todo・運動記録を直接操作するための専用 REST API 基盤です。

### 4-1. 認証と認可

- アプリの設定画面で発行した API キーで認証する。
- 平文キーは保存せず、ハッシュ照合で紐づくアカウントの同期データだけを読み書きする（他ユーザーのデータにはアクセスできない）。
- 読み取り専用キー（`apiKeys` の `scope: "read"`）は一覧取得だけを許可する。
- 操作手順・リクエスト形式の詳細は公開リポジトリの対象外（実装は `firebase-functions/src/agentApi/`）。

### 4-2. エージェント API の処理フロー（概要）

1. HTTPS で `agentApi` を呼び出す
2. API キーの検証後に Firebase Auth で所有者を毎回照会する。停止・削除なら 401、照会障害なら 503 を返し、最終利用時刻を更新しない
3. ルーティングし、読み取り専用キーで一覧取得以外なら 403 を返す
4. 一覧取得以外なら、キーごとの書き込み回数を数え、上限（1 分間に 60 回）を超えていれば 429 を返す。最終利用時刻も、回数と同じトランザクションで更新する
5. 入力検証のあと、当該ユーザーの同期データを読み書きする。一覧取得では、最終利用時刻の更新を読み取りと同時に進める
6. 必要に応じて同期スナップショットを残し、最終利用時刻の更新が終わってから応答する

3・4 で断る要求では、最終利用時刻だけを更新し終えてから失敗を返します（認証の後にキーが失効した 401 を除く）。最終利用時刻だけの更新に失敗しても、応答は変えません。

---

## 5. セキュリティモデル

### 5-1. Firestore セキュリティルール (`firestore.rules`)

- **`users/{userId}`**:
  認証済みユーザー本人のみ読み書き可能（`request.auth.uid == userId`）。
- **`bugReports/{reportId}`**:
  認証済みユーザーであれば新規作成（`create`）可能。ただし `status == "pending"`, 必須フィールドの存在、文字数制限、`createdAt == request.time`（serverTimestamp）の改ざん防止ルールを強制。更新・削除はクライアントから一切禁止（Cloud Functions のみ書き換え可能）。
- **`apiKeys/{keyHash}`**:
  自身の `uid` に紐づくキーのみ `create`, `delete`, `read` 可能。第三者のキーの読み書きや UID 偽装は拒否。

### 5-2. 秘密情報の管理

- **Firebase Functions Secrets**:
  スクラムかんばんの起票 API に必要な `SCRUM_BOARD_CREDENTIALS` は Secret Manager で管理します。報告・問い合わせを Claude で整形するための Anthropic API キー `ANTHROPIC_API_KEY` も Secret Manager で管理します（整形を使わない場合は値に `none` を登録）。起票先の変更には `SCRUM_BOARD_ORIGIN` と `SCRUM_BOARD_PROJECT_ID` を使います。既定の起票先は daily-routine プロジェクトの「受付」列です。
- **FCM Service Worker 自動生成**:
  Firebase 設定情報を公開リポジトリに残さないため、ビルド時に `.env.local` から `tools/generate-firebase-messaging-sw.mjs` を通じて動的生成されます。

---

## 📖 関連ドキュメント

- [実装機能リファレンス](../04-reference/features.md)
- [コーディング規約](./coding-standards.md)
- [レビュー教訓集](./review-lessons.md)
- [GitHub Actions CI/CD ガイド](./github-actions-guide.md)
- [クラウド同期セットアップ](../01-getting-started/SYNC_SETUP.md)
