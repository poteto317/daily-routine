# 起動時にポップアップ認証の iframe を読み込まない（#119）

## 目的

スマホと Safari で、ログイン状態の復元の前に入る不要な外部通信をなくし、ホームが出るまでの待ちを減らす。

## 原因

`getAuth(app)` は、ポップアップ・リダイレクト認証用の resolver（`browserPopupRedirectResolver`）を必ず付けて `initializeAuth` を呼ぶ。Auth SDK は、モバイルブラウザ・Safari・iOS では、保存済みログインの復元より先に resolver の初期化を待つ。この初期化は `https://apis.google.com/js/api.js` と `authDomain` の iframe（`/__/auth/iframe`）を読み込む。

アプリの認証は匿名とメール・パスワードだけで、ポップアップもリダイレクトも使っていない。

## 変更

`src/lib/firebase-modules/initialize.ts` の `getAuth(app)` を `initializeAuth(app, { persistence })` に替える。`popupRedirectResolver` は渡さない。

- `persistence` は `getAuth` と同じ順の `indexedDBLocalPersistence`、`browserLocalPersistence`、`browserSessionPersistence` にする。保存先を省くと、そこにある既存のログインを見つけられない。順番を変えると、保存先の優先順位が変わる
- `initializeFirebaseIfConfigured` を 2 回呼んでも例外にならない。`initializeAuth` は、前回と同じ設定なら既存の Auth を返す

## 変えないもの

- App Check を Auth より先に初期化する順序
- `getAuth` だけが行う処理のうち、`__FIREBASE_DEFAULTS__` による Auth エミュレーターへの接続とトークンの Cookie 同期は、このアプリでは設定していないので引き継がない
- CSP の許可先。ポップアップ用の許可（`apis.google.com` など）を外すかどうかは、reCAPTCHA への影響と合わせて別に判断する

## 受け入れ条件

1. モバイルの User-Agent で起動しても、`apis.google.com/js/api.js` と `/__/auth/iframe` を要求しない
2. 変更前の版でログインした状態が、変更後の版でも残る
3. 匿名・メールのログインとログアウトが動く
4. 初期化済みの App がある状態で再び初期化しても（HMR を含む）例外にならず、同じ Auth を使い続ける
5. App Check を Auth より先に初期化する
