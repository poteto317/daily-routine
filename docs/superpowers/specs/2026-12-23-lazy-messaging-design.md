# 起動時の読み込みから、使わない Firebase の機能を外す（#132）

## 目的

未ログインの画面を含むすべての起動で読み込む JavaScript を減らし、画面が使えるまでの時間を短くする。

## 現状

- `initialize.ts` が、起動時に Firebase Storage と Messaging を読み込んで初期化する
- Storage は、`getStorageInstance` を含めてアプリのどこからも使われていない。不具合報告の画像は Cloud Functions 経由で送る
- Messaging は、通知を許可した人の登録（`syncRoutinesToFirebase`）と通知のテストでだけ使う
- `onForegroundMessage` は公開しているだけで、呼び出し元が無い

## 変えること

- Storage の初期化・`getStorageInstance`・状態の `storage` と、そのエラー文言を削除する
- `onForegroundMessage` を削除する。呼び出し元が無く、残すと Messaging を起動時に読み込む理由になる
- Messaging は、`getFCMToken`・`deleteFCMToken` が最初に呼ばれたときに動的に読み込み、対応しているかを確かめてから初期化する。読み込みと初期化は 1 回だけ行い、同時に呼ばれたら同じ処理を待つ
- コードを読み込めない（通信断など）か、初期化が例外になったら、`getFCMToken` は `messaging-not-available` のエラーにし、次に呼ばれたときにやり直す。`isSupported()` が偽なら、起動中はやり直さない（IndexedDB の一時的な失敗でも偽になるが、今と同じ扱い）
- `deleteFCMToken` は、初期化を待ってから消す。使えないときは、今と同じく例外にせず `false` を返す

## 変えないこと

- 通知の登録・解除・テストの結果と、エラーの種類（`messaging-not-available`・`permission-denied`・`token-not-generated`・`token-retrieval-failed`）
- トークンを取る前と、Service Worker の登録を待った後の、通知の許可の確認。許可を求める画面を SDK に出させない
- 読み込むコードが端末にもサーバーにも無いとき（オフラインの初回、配布が変わった後も開いたままの古いタブ）は、今と違い、使えないという結果になる。オンラインで開き直せば、起動時の再登録で回復するので、事前のキャッシュには足さない
- 呼び出し側の順序（トークンの取得 → 所有者の確認 → 送信 → 必要なら削除と取り直し）
- App Check を Auth より先に初期化すること
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` の設定（Firebase の設定の一部として渡し続ける）

## 確かめたこと

- 今は、起動時の判定が偽か、初期化が例外（`messagingSenderId` が無いときなど）になると、その起動中はやり直さず、`messaging-not-available` になる
- 使う入口は、ログイン後の再登録（`useAuthStateChangedHandler.ts`）・ルーティンの保存（`routinePersistenceSync.ts`）・通知のテスト（`useNotificationTestAction.ts`）の 3 つで、どれも通知を許可した後にだけ呼ぶ。許可していない人は Messaging を読み込まない
- `firebase/functions` は、Messaging のコードが読み込み済みで通知を許可していれば、呼び出しに通知のトークンを付ける。関数の側はこれを使っていないので、付かなくなる時間があっても動作は変わらない

## 受け入れ条件

1. 本番ビルドで、未ログインの画面と、通知を許可していないログイン後のホームを開いたときに読み込むコードに、Storage と Messaging の SDK の本体が入っていない。対象はページが読み込む `/_next/static/` の JavaScript で、通知用の Service Worker が別に読み込む分は除く。`firebasestorage.googleapis.com` と `fcmregistrations.googleapis.com` の文字列で判定し、変更前のビルドでは見つかることも確かめる（パッケージ名は `@firebase/app` にも入っているので使わない）
2. ログイン済みで通知を許可していて、Functions の URL と送る予定がある場合は、開くと Messaging を読み込んでから登録を送る。通知のテストも今と同じ結果になる
3. 同時に 2 回呼んでも初期化は 1 回。読み込みか初期化に失敗した後の呼び出しは、やり直して成功する（コードを取得できるようになった場合）。`isSupported()` が偽なら、次の呼び出しでも確かめ直さない
4. コードの読み込みの失敗と初期化の例外は、`token-retrieval-failed` ではなく `messaging-not-available` になる。`deleteFCMToken` は初期化を待ってから消し、使えないときは `false` を返す
5. 初期化を待つ間に通知の許可を失ったら、SDK のトークン取得を呼ばない
6. 起動時に読み込む JavaScript の量（条件 1 と同じ範囲の圧縮後。毎回新しいコンテキストで、Service Worker を止めて測る）と、回線を 1.6 Mbps・CPU を 4 倍遅くした Chromium でログイン画面のボタンが使えるまでの時間が、変更前より小さいことを、交互に各 7 回測った中央値で確かめる

## 計測の結果

本番ビルドを Chromium で開いて、変更前後を比べた。

- 未ログインの画面で読み込む JavaScript（圧縮後）: 213.8 → 203.3 KB。ログイン後のホームは 422.2 → 411.8 KB
- ログイン画面のボタンが使えるまで（1.6 Mbps・往復 150 ミリ秒・CPU 4 倍遅く、交互に 7 回ずつの中央値）: 1,686 → 1,619 ミリ秒
- Storage と Messaging の SDK の本体は、変更前は両方が含まれ、変更後はどちらも含まれない
- 通知を許可した状態では、変更前後とも、起動時にトークンの取得と登録の送信まで進み、通知のテストも成功する

## 更新する文書

- `docs/02-development/architecture.md` の `initialize.ts`（Messaging を非同期に初期化）と `messaging.ts`（フォアグラウンド通知の購読）・`state.ts`（Messaging の保持）の説明と、新しい `messagingLoader.ts` の行
