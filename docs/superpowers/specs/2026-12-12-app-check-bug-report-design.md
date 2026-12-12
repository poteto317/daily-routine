# 不具合報告・Auth に Firebase App Check を導入する 設計書

カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/76?project=8

## 背景

不具合報告のテキスト作成は、認証済みクライアントが Firestore の `bugReports` へ直接 `setDoc` する。画像付き報告は callable `submitBugReportWithImages` を呼ぶ（ソースとテストはあるが、`firebase-functions/src/index.ts` からは未エクスポート）。どちらも、公式 Web アプリ以外から Firebase SDK と ID トークンだけで呼べる。Identity Toolkit も、API キーがあれば公式アプリ外から呼べる。

親カード #50 から切り出した対策が App Check である。匿名の作り直し対策（#50）は別カードで済んでおり、今回は戻さない。App Check は「公式アプリからの要求か」を見る。匿名拒否の代わりにはしない。

受け入れ条件の欄は空である。カード本文の「やること」を受け入れ条件とする。

1. Web クライアントで App Check を初期化する。
2. Firestore と Callable（将来の画像報告を含む）で enforce する。
3. デバッグトークンと本番強制の運用手順を文書化する。

## 現状

- `src/lib/firebase-modules/initialize.ts` は、設定があるとき `initializeApp` のあとブラウザで Auth / Firestore / Storage を作る。App Check は無い。
- `firestore.rules` の `bugReports` create は認証・非匿名・所有者・フィールドを見る。`request.app` は見ない。
- `submitBugReportWithImages` の `onCall` オプションに `enforceAppCheck` は無い。
- サイトキー用の環境変数も、運用文書も無い。

## 決めたこと

推奨案を採用する。ユーザー確認はしない（feature-queue の方針）。

### プロバイダと初期化

1. Web のプロバイダは reCAPTCHA v3（`ReCaptchaV3Provider`）にする。Enterprise やカスタムプロバイダは使わない。
2. サイトキーは `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` から読む。サイトキーは公開値なので `NEXT_PUBLIC_*` でよい。値の前後空白を除いた結果が空、または `your-` で始まる見本値なら未設定とする。
3. 初期化は `initializeFirebaseIfConfigured` の中で、`initializeApp` の直後、`getAuth` / `getFirestore` / `getStorage` より前に行う。サーバー描画（`window` が無い）では App Check を初期化しない。
4. `initializeAppCheck` は同じ `FirebaseApp` に対して 1 回だけ呼ぶ。`isTokenAutoRefreshEnabled` は `true`。
5. 同じ `FirebaseApp` の再初期化はしない。別の `FirebaseApp` は、それぞれ初期化する。

### サイトキーが無いとき

6. Firebase が設定されていて、ブラウザでサイトキーが未設定なら、`initializeAppCheck` を呼ばない。デバッグプロバイダへも倒さない（L-462）。状態は「App Check 未準備」にする。
7. このとき `submitBugReport` は `setDoc` も callable も呼ばず、コード `app-check/unavailable` の例外で reject する（L-001）。成功扱いにしない。フォームの既存の送信失敗表示に、App Check 未準備用の文言を出す。
8. ログイン・同期・ストレージなど、報告以外の Firebase 利用は今回止めない。カードの対象は報告の作成と、Auth へのトークン付与である。サイトキー欠落でアプリ全体を起動不能にはしない。本番の Auth / Firestore 強制は、サイトキーを配ったクライアントが載ってから運用手順で有効にする。

### デバッグトークン

9. デバッグトークンはビルド時の環境変数に入れない。`NEXT_PUBLIC_*` に入れると本番バンドルへ残り、登録済みトークンがあれば reCAPTCHA を迂回できる（L-462、L-029）。
10. ローカル確認では、開発者がブラウザでアプリ読み込み前に `globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN` へ、コンソールに登録したトークン文字列を入れる。アプリはこれを読まない。Firebase SDK が読む。
11. アプリはホスト名が `localhost` / `127.0.0.1` / `::1` / `[::1]` のときだけ、未設定の `FIREBASE_APPCHECK_DEBUG_TOKEN` を `true` にする。IPv6 の URL では `location.hostname` が `[::1]` になる。`true` は SDK にトークンをコンソールへ出させる。本番ホストでは `true` にしない。すでに開発者が文字列を入れている場合は上書きしない。
12. デバッグトークンの値をログ、例外文言、画面、文書の例に書かない（L-027、L-031）。文書は「コンソールが発行した値をローカルのブラウザだけに入れる」と書き、値そのものは載せない。

### Firestore

13. `match /bugReports/{reportId}` の `allow create` と `allow read` に `request.app != null` を足す。create だけだと、トークン無しの SDK が自分の報告を読める。update / delete は既存どおり `false` のまま（L-021）。
14. 条件は `allow create:` 節と `allow read:` 節を切り出して consistency テストで固定する（L-021 の出典追記）。ブロック全体の部分一致にしない。
15. `bugReports` にサブコレクションは無い。今回ネスト経路は増やさない（L-7531）。増やす場合は親と同じ `request.app` をその match に書く。
16. `users`、`apiKeys`、`accounts` のルールは今回変えない。オフアプリの同期やキー操作の抑止はカードの範囲外。
17. ルールの編集はブロック名 `bugReports` で位置を特定し、差分が他の match に入っていないことを確認する（L-030）。

### Callable

18. `submitBugReportWithImages` の `onCall` に `enforceAppCheck: true` を足す。`consumeAppCheckToken` は付けない（既定の再利用可）。未エクスポートでも、ソースとテストのオプションを揃える。
19. 既存の未認証・匿名・入力検査は、App Check 強制の後ろではなくハンドラ内に残す。App Check 失敗は Firebase がハンドラの前に拒否する。テストはオプションに `enforceAppCheck: true` があることを固定する。

### Auth

20. コードから Identity Toolkit を強制する API は無い。クライアントが Auth より先に App Check を初期化し、SDK がトークンを付ける。本番の強制は Firebase コンソールの Authentication の App Check 強制で行う。手順を運用文書に書く。
21. コンソールの Firestore 強制も同じ文書に書く。有効化の順序は「サイトキー付きクライアントを公開 → メトリクスで有効トークンを確認 → Authentication と Firestore の強制をオン → `request.app` 付きルールをデプロイ」。ルールだけ先に出すと、旧クライアントの報告作成が拒否される。強制をクライアント公開より先にすると、ログインが拒否される。

### 文書と見本

22. 運用手順は `docs/02-development/app-check.md` に書く。内容は、reCAPTCHA v3 のサイト登録、許可ドメイン、デバッグトークンの登録とローカルでの入れ方、上記の有効化順序、サイトキー欠落時は報告だけが失敗すること。
23. `.env.local.example`、`docs/01-getting-started/SETUP_CHECKLIST.md` の環境変数表、`README.md` の Firebase 環境変数の並びにサイトキーを足す。デバッグトークン用の環境変数は足さない。
24. `.env.local` は既存の `.gitignore` で無視される。デバッグトークンはファイルにも置かないので、新しい ignore は不要。

### 対象外

- 匿名拒否、日次枠、画像上限の変更
- 同期・API キー・アカウント管理ルールへの App Check
- Storage ルール（クライアント書き込みは既に拒否）
- App Check のエミュレータ結合テスト
- 画像 callable の再エクスポートとデプロイ

## 変更方針

### クライアント

- `src/lib/firebase-modules/appCheck.ts` に、サイトキー判定、ローカルホスト判定、初期化、準備状態の読み取りを置く。
- `initialize.ts` から呼ぶ。`firebase/app-check` は `appCheck.ts` でだけ import する。
- アカウント作成の一時 Firebase アプリでも、`initializeAuth` の前に `initializeAppCheckIfBrowser` を呼ぶ。初期化済みの判定は `FirebaseApp` ごと。呼び出しは feature から `@/lib/firebase` 経由にする。
- `submitBugReport` は匿名判定のあと、準備できていなければ書き込まず reject する。
- 文言は `src/features/bug-report/locales/ja.json` に足し、`useBugReportForm` が `app-check/unavailable` をその文言へ写す。

### テスト

- 設定あり・サイトキーあり・ブラウザ: `initializeAppCheck` が 1 回、reCAPTCHA v3、自動更新 true。呼び出しは `getAuth` より前。
- サイトキー未設定・空・見本値: `initializeAppCheck` を呼ばず、報告送信が reject し `setDoc` / callable を呼ばない。
- ローカルホスト: グローバルが空なら `true` になる。本番ホスト: `true` にしない。開発者が入れた文字列は残る。
- デバッグ用の環境変数を読まない。例外とログにトークン文字列が出ない。
- `rulesConsistency` で create 節と read 節に `request.app != null` がある。
- callable テストのオプション期待値に `enforceAppCheck: true` を足す。
- 非匿名・準備済みの既存成功パスは壊さない。

### 検証

実装後は `npm run verify`。

## 代替（採らない）

| 案 | 理由 |
|---|---|
| コンソール強制だけ | ルールと callable が強制前の期間、直叩きを止められない。カードは Firestore / Callable の enforce を求めている |
| Firestore 強制を全コレクションのルールへ広げる | カード範囲外。同期まで一斉に止まる |
| サイトキー欠落でアプリ全体を止める | 同期とログインまで落ちる。報告の fail-closed と運用手順で足りる |
| デバッグトークンを `NEXT_PUBLIC_*` に置く | 本番バンドルに残る |
| reCAPTCHA Enterprise | カードは reCAPTCHA 等。v3 で足り、コンソール手順が単純 |

## 受け入れ条件

1. Firebase 設定のあるブラウザで、サイトキーがあるとき App Check が Auth より先に初期化される。
2. サイトキーが無いとき、不具合報告は書き込まずに失敗し、成功表示にならない。
3. `bugReports` の create と read は `request.app != null` を要求する。匿名拒否など既存条件は残る。
4. 画像 callable の `onCall` は `enforceAppCheck: true` である。
5. デバッグトークンはビルド変数にせず、ローカルホスト以外でデバッグモードを自動では有効にしない。
6. 運用文書に、デバッグトークンの扱いと、本番で Authentication / Firestore を強制する順序がある。

## 気をつける知見

- **L-001**: App Check 未準備の報告は reject し、成功表示や入力消去をしない。
- **L-021**: create / read の条件を節単位で足し、consistency テストで固定する。更新許可は足さない。
- **L-027 / L-029 / L-031**: デバッグトークンをログ・例外・文書の例に出さない。漏れのテストは、トークンを含む失敗経路で値が転記されないことを見る。
- **L-030**: ルール編集は `bugReports` ブロックに限定し、差分で他ブロックを確認する。
- **L-462**: サイトキー欠落をデバッグプロバイダや「開発だから通す」に倒さない。デバッグ自動有効はローカルホストだけ。
- **L-7531**: 今回サブコレクションは足さない。足すなら親と同じ App Check 条件をその match に書く。
