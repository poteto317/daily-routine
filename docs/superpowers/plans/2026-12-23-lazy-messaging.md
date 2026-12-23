# 起動時の読み込みから、使わない Firebase の機能を外す 実装プラン（#132）

設計: `docs/superpowers/specs/2026-12-23-lazy-messaging-design.md`

各タスクは、失敗するテストを先に書いて進める。コミットは最後にまとめて行う。場所は、断りがなければ `src/lib/firebase-modules/`。

## タスク 1: 使っていない物を消す

- `storage.ts` と `__tests__/storage.test.ts`、`initialize.ts` の `getStorage`、`state.ts` の `storage`、`src/lib/firebase.ts` の `getStorageInstance`、`src/lib/locales/ja.json` の `firebaseStorage` を消す
- `messaging.ts` と `src/lib/firebase.ts` の `onForegroundMessage` を消す
- 状態を作っているテスト（`initialize.test.ts`・`messaging.test.ts`・`src/lib/__tests__/firebase.test.ts` 、`auth.test.ts`・`firestore.test.ts`・`src/features/auth/context/__tests__/AuthContext.test-setup.tsx`）から、`storage`・`getStorageInstance`・`onForegroundMessage` に関わる分だけを消す。`npm run typecheck` を通す

## タスク 2: Messaging を使うときに読み込む

- `messagingLoader.ts`（新規）: `loadMessaging(): Promise<{ messaging, getToken, deleteToken } | null>`。`import("firebase/messaging")` → `isSupported()` → `getMessaging(app)`。結果の Promise をモジュールに 1 つだけ持ち、例外で終わったら捨てて次にやり直す。アプリが初期化されていない・対応していないときは `null`
- `initialize.ts` から Messaging の処理と `waitForFirebaseMessaging` を消し、`state.ts` の `messaging` も消す（持ち主を `messagingLoader.ts` だけにする）
- `messaging.ts`: `getFCMToken`・`deleteFCMToken` は `loadMessaging()` を待って使う。`getFCMToken` は `null` と例外のどちらでも `messaging-not-available` にし、`deleteFCMToken` は `false` を返す。`firebase/messaging` からの静的な import は型だけにする
- 状態の `messaging: null`（`auth`・`firestore`・`messaging`・`initialize` の各テスト）と、`initialize.sdk.test.ts` の `firebase/messaging` のモックを消す。`npm run typecheck` を通す
- テスト: `messagingLoader.test.ts` は、毎回 `jest.resetModules()` → `jest.doMock("firebase/messaging", …)` → `../messagingLoader` と `../state` の `await import` の順で作り直す（結果をモジュールに持つため。`state` も同じ回に読んだ物で `app` を入れる）。`import` の失敗は、factory を 1 回目だけ例外にして作る。1 回だけの初期化、同時の呼び出し、`import` の失敗と `getMessaging` の例外のそれぞれの後に次の呼び出しが成功すること、`isSupported()` が偽なら 2 回呼んでも判定は 1 回であること、アプリ無しを確かめる。`messaging.test.ts` は `loadMessaging` を差し替える形にし、今ある確認（許可・待つ間の許可の喪失・エラーの変換）を残し、`loadMessaging` が例外・`null` のときの `getFCMToken` と `deleteFCMToken`、初期化を待ってから消すことを足す。`loadMessaging()` は、`token-retrieval-failed` に変える `try` の外で待つ。`initialize.test.ts` の Messaging の確認は `messagingLoader.test.ts` へ移す

## タスク 3: 計測・検証・文書

- 計測: `.claude/dev-flow/measure-initial.mjs`（新規。git 管理外）。未ログインの画面を開き、読み込んだスクリプトの圧縮後の合計と、「匿名でログイン」が押せるまでの時間を、設計の条件 6 のとおり測る。小さくならなければコミットせず、設計に戻る
- コードの判定（条件 1）: 未ログインの画面と、通知が未許可のログイン後のホームで、ページが読み込んだ `/_next/static/` の JavaScript の本文に、設計の 2 つの文字列が無いことを確かめる。変更前のビルドでは両方が見つかることも確かめる
- 通知の動作（条件 2）: `NEXT_PUBLIC_FUNCTIONS_URL` と FCM の設定を偽の値で入れたビルドで、通知を許可し、送る予定がある状態で開く。Service Worker を許可し、`addInitScript` で `PushManager.prototype` の `getSubscription`・`subscribe` を偽物にする（ブラウザ自身がプッシュサービスへつなぐ処理は、通信の差し替えでは止められない）。`firebaseinstallations`・`fcmregistrations`・Functions の応答を差し替え、本番へ送らない。ビルドには送信者 ID・base64url として読める VAPID キー・`https://<偽名>.cloudfunctions.net/syncRoutines` を入れる。合格の条件は、変更前と変更後の両方で、許可が `granted` になり、通知のテストが成功し、偽のトークンが `/syncRoutines` に届くこと（失敗どうしの一致を合格にしない）。Messaging のコードの取得、トークンの取得、登録の送信の順になることと、通知のテストの結果が変更前と同じことを確かめる
- 文書: 設計のとおり
- `npm run verify` と、変更したファイルの prettier
