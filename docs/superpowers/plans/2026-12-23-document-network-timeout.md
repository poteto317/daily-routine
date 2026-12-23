# 電波が弱いとき、キャッシュした HTML で起動する 実装プラン（#120）

設計: `docs/superpowers/specs/2026-12-23-document-network-timeout-design.md`

## Task 1: 時間切れの設定

1. `src/service-worker/__tests__/custom-sw.test.js` の既存の `it` の中で、`custom-sw.js` を import した後に、HTML 用のキャッシュ名（モックの `test-cache`）で作る `NetworkFirst` へ `networkTimeoutSeconds: 3` を渡すことを確かめ、失敗を確認する。登録は import した時の 1 回だけなので、別の `it` には分けない
2. `src/service-worker/custom-sw.js` の HTML 用 `NetworkFirst` に `networkTimeoutSeconds: 3` を足す。「失敗時のみキャッシュへ」という今のコメントも直す
3. 文書と確認表を更新する
   - `docs/04-reference/features.md`: HTML ドキュメントのキャッシュの説明
   - `docs/03-testing/test-matrix.md` の 17-2（プリキャッシュ）の備考と、`src/features/test-matrix/detailed-test-cases/group-16-18.ts` の 17-2 の詳細ケース: 遅い回線での起動。新しい項目 17-5 以降は足さない（`testMatrixIdMigration.ts` が旧版データの印として扱うため）

## Task 2: ブラウザでの確認

設定値のテストだけでは Workbox の動作が分からないので、本番ビルドを `next start` で動かし、HTML の応答だけを遅らせる中継サーバーを前に置いて、Chromium で確かめる。Firebase は偽の設定にし、外部への通信は遮断する。中継サーバーは応答を遅らせるだけで、接続は閉じない。

1. 通常の応答で開き、Service Worker が有効になってトップページがキャッシュに入るのを待つ
2. HTML の応答を 10 秒遅らせて開き直し、次を確かめる
   - 約 3 秒で画面が表示され、遅れた応答が届く前に画面の切り替えなどの操作に反応する
   - 遅れた応答が届いた後、キャッシュの HTML が新しくなる（HTML の nonce が変わる）
   - コンソールに CSP 違反が出ない
3. 遅れを無くして開き直し、応答の HTML が使われることを確かめる
4. `document-cache` を消して 5 秒遅らせ、応答を待って表示されることを確かめる。7 日の期限切れは、既存の `ExpirationPlugin` の動作に任せて確認しない
5. 作業用の複製で表示する文字列を変えて 2 つ目の版をビルドし、1 つ目の版のファイルを返さないサーバーへ替える。1 つ目の版の HTML が使う JS に、2 つ目のサーバーで 404 になるものがあることを先に確かめる。次のどちらでも、HTML を遅らせてホームが表示され、CSP 違反が出ないことを確かめる
   - 切り替わる前: 中継サーバーで `sw.js` の応答を止め、古い Service Worker のままにする。開いたことのない画面も 1 つ開き、失敗したときの表示と、開き直して戻るかを記録する
   - 切り替わった後: `sw.js` の応答と HTML の遅れを戻し、新しい Service Worker が有効になって、`activated` になり（`warmDocumentCache` の完了を含む）、キャッシュの HTML の nonce が変わるのを待ってから、HTML を遅らせる

## 仕上げ

`npm run verify`、変更ファイルの prettier。
