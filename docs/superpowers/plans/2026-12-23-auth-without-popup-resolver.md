# 起動時にポップアップ認証の iframe を読み込まない 実装プラン（#119）

設計: `docs/superpowers/specs/2026-12-23-auth-without-popup-resolver-design.md`

## Task 1: Auth の初期化

1. `src/lib/firebase-modules/__tests__/initialize.test.ts` のモックを `initializeAuth` と 3 つの persistence に替え、次を確かめるテストを書いて失敗を確認する
   - `initializeAuth` に渡す設定が `{ persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] }` と一致する（`popupRedirectResolver` を含まない）。3 つの persistence は互いに異なる値にし、resolver もモックに入れて、渡した値を `toStrictEqual` で比べる
2. `src/lib/firebase-modules/initialize.ts` の `getAuth(app)` を `initializeAuth(app, { persistence: [...] })` に替える。resolver を渡さない理由をコメントに残す
3. `src/lib/__tests__/firebase.test.ts` のモックと、App Check が Auth より先に初期化されるテストを `initializeAuth` に合わせる
4. 実際の `firebase/app` と `firebase/auth` を使うテストを `src/lib/firebase-modules/__tests__/initialize.sdk.test.ts` に足す。`initializeFirebaseIfConfigured()` を 2 回呼んでも例外にならず、`getFirebaseState().auth` が同じ参照であることを確かめる
   - 設定は `jest.mock("../config", ...)` で設定済みにし、1 回目の後に auth が null でないことを確かめてから比べる
   - モバイルの User-Agent で認証の準備が終わり、`apis.google.com` のスクリプトが足されないことも確かめる

## Task 2: 実際の SDK での確認

モックだけでは iframe の有無と既存ログインの引き継ぎが分からないので、ブラウザで確かめる。本番の Firebase には利用者を作らず、手順のすべてで Auth の応答（signUp、signInWithPassword、accounts:lookup）を差し替える。

1. 変更前のコードをモバイルの User-Agent で開き、`apis.google.com/js/api.js` と `/__/auth/iframe` への要求が出ることを確認する
2. 変更後のコードを同じ条件で開き、どちらの要求も出ないことを確認する
3. 変更前のコードで保存した匿名ログインが、同じブラウザのデータのまま、変更後のコードでも復元されることを確認する。同じ uid のまま、signUp が再び呼ばれないことで判定する
4. 変更後のコードで、ログアウトと匿名・メールのログインを確認する
5. 変更後のコードで開いたページのまま `initialize.ts` に一時的なログを足して保存し、再評価されたことをログで確かめる。`auth/already-initialized` が出ず、ログインも保たれることを確認する（Task 1-4 の補助。再読み込みになっていないことも目印で確かめる）

## 仕上げ

`npm run verify`、変更ファイルの prettier。
