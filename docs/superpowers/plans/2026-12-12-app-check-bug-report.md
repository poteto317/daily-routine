# 不具合報告・Auth の Firebase App Check Implementation Plan

> 実装中はコミットしない。コミットは後の `/commit-ja` で責務ごとに分ける。

設計: `docs/superpowers/specs/2026-12-12-app-check-bug-report-design.md`

## Goal

公式 Web アプリ以外からの不具合報告の直叩きと、Auth への App Check トークン未付与を抑える。サイトキーがあるブラウザでは Auth より先に App Check を初期化し、`bugReports` の create / read と画像 callable で強制する。デバッグトークンと本番強制の順序を文書化する。

## Architecture

`src/lib/firebase-modules/appCheck.ts` がサイトキー判定、ローカルホストでのデバッグフラグ、`initializeAppCheck`、準備状態を持つ。`initialize.ts` は `initializeApp` の直後、`getAuth` / `getFirestore` / `getStorage` より前に、ブラウザのときだけこれを呼ぶ。`submitBugReport` は準備できていなければ書き込まず `app-check/unavailable` で reject する。ルールと callable オプションがサーバー側の強制である。コンソールの Authentication / Firestore 強制は文書の運用手順であり、この実装ではコンソールを操作しない。

## Tech Stack

Firebase JS SDK `firebase/app-check`（`firebase` ^12.8.0 に含まれる）、Firestore rules、Cloud Functions v2 `onCall`、Jest。検証は最後に `npm run verify`。

## Global Constraints

- プロバイダは `ReCaptchaV3Provider`。サイトキーは `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY`。trim 後が空、または `your-` で始まる値は未設定。
- デバッグトークンを環境変数にも `.env.local.example` にも置かない。アプリはトークン値を読まない。
- ローカルホストは `localhost` / `127.0.0.1` / `::1` だけ。本番ホストでは `FIREBASE_APPCHECK_DEBUG_TOKEN` を `true` にしない。開発者が既に入れた値は上書きしない。`true` の設定は `initializeAppCheck` より前。
- サイトキー欠落時は `initializeAppCheck` を呼ばず、デバッグプロバイダへ倒さない。報告以外の Firebase 利用は止めない。
- ルール変更は `match /bugReports/{reportId}` の `allow create` と `allow read` だけ。`users` / `apiKeys` / `accounts` は触らない。
- `submitBugReportWithImages` の `onCall` に `enforceAppCheck: true` を足す。`consumeAppCheckToken` は足さない。関数の再エクスポートはしない。
- 匿名拒否、日次枠、画像上限、`AuthGuard` は変えない。
- 実装中はコミットしない。

## File map

- 新規: `src/lib/firebase-modules/appCheck.ts`、`src/lib/firebase-modules/__tests__/appCheck.test.ts`、`docs/02-development/app-check.md`
- 変更: `src/lib/firebase-modules/initialize.ts`、`src/lib/firebase.ts`、`src/lib/__tests__/firebase.test.ts`、`src/features/bug-report/api.ts`、`src/features/bug-report/__tests__/api.test.ts`、`src/features/bug-report/hooks/useBugReportForm.ts`、`src/features/bug-report/__tests__/useBugReportForm.test.tsx`、`src/features/bug-report/locales/ja.json`、`firestore.rules`、`src/features/bug-report/__tests__/rulesConsistency.test.ts`、`firebase-functions/src/bugReport/imageIntake/imageReportFunctions.ts`、`firebase-functions/src/bugReport/imageIntake/__tests__/imageReportFunctions.test.ts`、`.env.local.example`、`README.md`、`docs/01-getting-started/SETUP_CHECKLIST.md`、`.github/copilot-instructions.md`

## Interfaces

- `initializeAppCheckIfBrowser(app: FirebaseApp): void` — ブラウザ以外では何もしない。サイトキーがあれば 1 回だけ初期化し、準備済みにする。無ければ準備なしのまま。
- `isAppCheckReady(): boolean` — 準備済みなら true。`@/lib/firebase` から再 export する。
- `submitBugReport` の拒否コード: `app-check/unavailable`。メッセージも同じコード文字列。匿名判定のあと、`setDoc` / callable の前。
- フォーム文言: `texts.status.appCheckUnavailable` = `報告の送信準備ができていません。時間をおいて再度お試しください。`
- callable オプション: 既存の `region` / `timeoutSeconds` / `concurrency` / `memory` に `enforceAppCheck: true` を足す。

## 気をつける知見

L-001、L-021、L-027、L-029、L-030、L-031、L-462、L-7531。

---

### Task 1: App Check 初期化

**Files:** `src/lib/firebase-modules/appCheck.ts`、`src/lib/firebase-modules/__tests__/appCheck.test.ts`、`src/lib/firebase-modules/initialize.ts`、`src/lib/firebase.ts`、`src/lib/__tests__/firebase.test.ts`

- [ ] 1.1 失敗するテストを `appCheck.test.ts` に書く。`firebase/app-check` をモックし、各テストで `jest.resetModules` と環境変数・`globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN` を戻す。ホスト名は jsdom の `location.hostname` を再定義できないので、`src/features/auth/__tests__/storage.test.ts` と同じく Location 実装の `_url.host` を差し替える。`::1` はホストにそのまま入れ、`[::1]` にはしない。
  - サイトキー `test-site-key`、ブラウザ: `initializeAppCheck` が 1 回。第 2 引数は `isTokenAutoRefreshEnabled: true` で、`provider` は `ReCaptchaV3Provider` のインスタンス。コンストラクタ引数は `test-site-key`。`isAppCheckReady()` は true。
  - 同じモジュールで初期化を 2 回呼んでも `initializeAppCheck` は 1 回。
  - サイトキーが未設定、空、空白だけ、`your-recaptcha-site-key`: `initializeAppCheck` を呼ばず、`isAppCheckReady()` は false。
  - `window` が無い状態を再現できるなら、そのときは呼ばない。再現できないなら、この分岐は実装の `typeof window === "undefined"` の早期 return で足り、テストはブラウザ側だけにする。
  - ホスト `localhost` / `127.0.0.1` / `::1` のそれぞれで、グローバル未設定なら初期化の直前にグローバルが `true`。
  - ホスト `example.com` かつグローバル未設定: 初期化後もグローバルは `true` にならない。
  - ホスト `localhost` / `127.0.0.1` / `::1` のそれぞれで、グローバルが既に `debug-token-should-not-leak`: その文字列のまま残る。
  - `console.log` / `info` / `warn` / `error` を spy し、上のトークン文字列をグローバルに置いた状態で初期化しても、どの呼び出し引数にもその文字列が含まれない。
  - `process.env` に `NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN` を置いても、アプリはその値をグローバルへ写さない。
- [ ] 1.2 `npm test -- src/lib/firebase-modules/__tests__/appCheck.test.ts` を実行し、失敗することを確認する。
- [ ] 1.3 `appCheck.ts` を実装する。`firebase/app-check` から `initializeAppCheck` と `ReCaptchaV3Provider` を import する。サイトキーは `process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` を関数の中で読む（モジュール読み込み時に固定しない）。準備フラグはモジュール内の変数。トークン値をログしない。
- [ ] 1.4 同じテストを再実行して通す。
- [ ] 1.5 `initialize.ts` で、`initializeApp` のあと、`typeof window === "undefined"` の return より前ではなく、ブラウザに入ってから `getAuth` より前に `initializeAppCheckIfBrowser(app)` を呼ぶ。`firebase.ts` から `isAppCheckReady` を export する。
- [ ] 1.6 `firebase.test.ts` の SDK モックに `firebase/app-check` を足す。設定ありの分岐で、サイトキーを `test-site-key` にしたとき、`initializeAppCheck` の呼び出し順が `getAuth`、`getFirestore`、`getStorage` より前であることを `mock.invocationCallOrder` で固定する。サイトキーを置かない既存の初期化テストは、`initializeAppCheck` が呼ばれないことと、例外にならないことを確認する。
- [ ] 1.7 `npm test -- src/lib/firebase-modules/__tests__/appCheck.test.ts src/lib/__tests__/firebase.test.ts` を通す。

### Task 2: 報告送信の fail-closed

**Files:** `src/features/bug-report/api.ts`、`src/features/bug-report/__tests__/api.test.ts`、`src/features/bug-report/hooks/useBugReportForm.ts`、`src/features/bug-report/__tests__/useBugReportForm.test.tsx`、`src/features/bug-report/locales/ja.json`

- [ ] 2.1 `api.test.ts` の `@/lib/firebase` モックに `isAppCheckReady: jest.fn(() => true)` を足し、既存の成功テストが今までどおり `setDoc` / callable を呼ぶことを保つ。`beforeEach` で `isAppCheckReady` を毎回 `true` に戻す。`clearAllMocks` は `mockReturnValue` を消さないので、失敗テストが `false` にしたまま次の成功テストへ進まないようにする。追加テスト: 非匿名かつ `isAppCheckReady` が false のとき、テキスト報告は reject し、`code` は `app-check/unavailable`、`setDoc` は呼ばれない。画像報告の同じ失敗は、先に `setImagesEnabledEnv("true")` してから画像を渡す。添付が無効のままだと App Check より前の「images are disabled」で落ち、この条件を見ていない。有効にした画像報告も reject し、`httpsCallable` は呼ばれない。グローバルに `debug-token-should-not-leak` を置いた同じ失敗で、`String(error)`、`error.message`、`error.code` にその文字列が無い。
- [ ] 2.2 テストを実行し、追加分が失敗することを確認する。
- [ ] 2.3 `submitBugReport` は匿名判定のあと `isAppCheckReady()` が false なら、コード付きの Error を throw する。`@/lib/firebase` から `isAppCheckReady` を import する。
- [ ] 2.4 `ja.json` に `status.appCheckUnavailable` を足す。`useBugReportForm` は `code === "app-check/unavailable"` のときその文言を出す。成功表示にせず、入力を消さない。`useBugReportForm.test.tsx` に、submit が `{ code: "app-check/unavailable" }` で reject したとき文言が `texts.status.appCheckUnavailable` で、status が `error` のままで、入力した `description` が残るテストを足す。
- [ ] 2.5 `npm test -- src/features/bug-report/__tests__/api.test.ts src/features/bug-report/__tests__/useBugReportForm.test.tsx` を通す。

### Task 3: Firestore ルール

**Files:** `firestore.rules`、`src/features/bug-report/__tests__/rulesConsistency.test.ts`

- [ ] 3.1 `rulesConsistency.test.ts` にテストを足す。`bugReports` ブロックを既存と同じ正規表現で取り出し、`allow create:` 節だけを切り出して `request.app != null` と、既存の `request.auth.token.firebase.sign_in_provider != 'anonymous'` の両方を含むことを見る。`allow read:` 節も切り出し、`request.app != null` と `resource.data.uid == request.auth.uid` を含むことを見る。`allow update, delete: if false;` は残す。
- [ ] 3.2 テストを実行し、失敗することを確認する。
- [ ] 3.3 `firestore.rules` の `bugReports` ブロックだけを編集する。`allow create` の先頭条件に `request.app != null` を足す。`allow read` にも `request.app != null` を足す。他の match は変えない。編集後に `git diff firestore.rules` を見て、差分が `bugReports` だけであることを確認する（L-030）。
- [ ] 3.4 `npm test -- src/features/bug-report/__tests__/rulesConsistency.test.ts` を通す。

### Task 4: 画像 callable

**Files:** `firebase-functions/src/bugReport/imageIntake/imageReportFunctions.ts`、`firebase-functions/src/bugReport/imageIntake/__tests__/imageReportFunctions.test.ts`

- [ ] 4.1 オプション期待値のテスト「東京リージョンで、時間・同時実行・メモリの上限を付けて作る」の期待オブジェクトに `enforceAppCheck: true` を足す。`consumeAppCheckToken` が無いことも、キー一覧の完全一致で固定する。
- [ ] 4.2 テストを実行し、失敗することを確認する。
- [ ] 4.3 `onCall` のオプションに `enforceAppCheck: true` を足す。ハンドラ内の未認証・匿名検査は残す。`index.ts` のエクスポートは変えない。
- [ ] 4.4 `npm test -- firebase-functions/src/bugReport/imageIntake/__tests__/imageReportFunctions.test.ts` を通す。

### Task 5: 運用文書と見本

**Files:** `docs/02-development/app-check.md`、`.env.local.example`、`README.md`、`docs/01-getting-started/SETUP_CHECKLIST.md`、`.github/copilot-instructions.md`

- [ ] 5.1 `docs/02-development/app-check.md` を書く。含める内容:
  - reCAPTCHA v3 のサイトを作り、Firebase コンソールの App Check に Web アプリを登録する。
  - 許可ドメインに本番ホストと、ローカル確認用の `localhost` を入れる。
  - デバッグトークンはコンソールで登録する。値は文書に書かない。ローカルでは、アプリを開く前にブラウザのコンソールで `globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = "<登録した値>"` とする。アプリはローカルホストで、値が未設定のときだけ `true` にし、SDK がトークンをコンソールへ出す。出た値をコンソールへ登録する。本番ホストではこの自動設定をしない。
  - サイトキーは `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY`。Vercel にも同じ名前で入れる。
  - 有効化の順序: サイトキー付きクライアントを公開する。App Check のメトリクスで有効なリクエストを確認する。そのあと Authentication と Cloud Firestore の強制をオンにする。最後に `request.app` 付きの `firestore.rules` を `firebase deploy --only firestore:rules` で出す。画像 callable を再エクスポートしてデプロイするときは、その関数も App Check 強制のまま出す。
  - サイトキーが無いと報告だけが失敗し、同期とログインは止まらない。
  - デバッグトークン用の環境変数は使わない。
- [ ] 5.2 `.env.local.example`、`README.md` の Firebase 環境変数の並び、`SETUP_CHECKLIST.md` の環境変数表、`.github/copilot-instructions.md` の同じ並びに `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` を足す。見本値は `your-recaptcha-site-key`。デバッグトークンの変数は足さない。
- [ ] 5.3 文書にトークンの実値や、環境変数名 `NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN` が無いことを `rg` で確認する。説明として「この名前の変数は使わない」と書く場合だけ、その否定文に限って名前が出てよい。

### Task 6: 検証

- [ ] 6.1 `npm run verify` を実行する。失敗したら直して、同じコマンドを再実行する。通るまで次へ進まない。
- [ ] 6.2 実装中はコミットしない。

## 実装後の変更

レビューで見つかった差分を、上のチェックリスト本文は書き換えずにここへ残す。

- ローカルホストは `localhost` / `127.0.0.1` / `::1` / `[::1]`。IPv6 の URL では `location.hostname` が `[::1]` になる。計画本文の「`[::1]` にはしない」は、jsdom の host 差し替えで `"::1"` を入れたときの話で、実 URL の hostname 判定ではない。
- `initializeAppCheck` は `FirebaseApp` ごとに 1 回。アカウント作成の一時アプリは `initializeAuth` の前に `initializeAppCheckIfBrowser` を呼ぶ。
- 追加で変えたファイル: `src/features/account-admin/accountAuthUser.ts`、`src/features/account-admin/__tests__/accountAuthUser.test.ts`、`src/lib/firebase-modules/__tests__/initialize.test.ts`、`src/features/bug-report/__tests__/BugReportPage.test.tsx`。
