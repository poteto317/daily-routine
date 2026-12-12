# Next.js の CSP を nonce ベースの script-src にする 設計書

カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/78?project=8

## 背景

#51 でベースライン CSP を `next.config.ts` の静的ヘッダーに載せた。`script-src` には `'unsafe-inline'` と `'unsafe-eval'` が残っている。nonce はリクエストごとに変わるので、静的ヘッダーでは付けられない。Next.js 16 のこのリポジトリでは、リクエスト前の処理は非推奨の `middleware` ではなく `src/proxy.ts` の `proxy` で行う。

受け入れ条件の欄は空である。カードの「やること」と完了条件を要件にする。

## 現状

- `src/lib/securityHeaders.ts` が CSP を含む `SECURITY_HEADERS` を持ち、`next.config.ts` が `/:path*` に載せる。
- `script-src` は `'self' 'unsafe-inline' 'unsafe-eval' https://www.gstatic.com https://www.googleapis.com https://apis.google.com`。
- `src/app/page.tsx` は静的にプリレンダされる。静的ページにはリクエスト時の nonce を付けられない。
- `proxy.ts` は無い。

## 影響範囲

カード本文の一覧を、今回の判断と対応させる。

| 対象 | 判断 |
| --- | --- |
| Next.js のインライン／bundler スクリプト | proxy が付けた CSP を Next が読み、フレームワークの script に nonce を付ける。ページは動的描画にする |
| WebGL | 必須画面は無い。今回 `script-src` / `worker-src` は足さない |
| Workbox `public/sw.js` と FCM `public/firebase-messaging-sw.js` | ページ側の `worker-src 'self' blob:` は変えない。ワーカーの実行は、そのスクリプト応答に付いた CSP の `script-src` が `importScripts` を縛る。`firebase-messaging-sw.js` は `https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js` と `firebase-messaging-compat.js` を `importScripts` する。文書用の nonce + `strict-dynamic` をこの応答に付けると、`strict-dynamic` がホスト許可を無視し gstatic の読み込みが落ちうる。ワーカー応答には文書用 CSP を付けず、gstatic を許す別の静的 CSP を付ける |
| `data:` / `blob:` 画像と外部 `https:` 画像 | `img-src` は #51 のまま |
| Open-Meteo・Firebase・Google API | `connect-src` は #51 のまま（`wss://*.firebaseio.com` を含む） |
| Firebase Auth iframe | `frame-src` は #51 のまま。`about:blank` / `srcdoc` は親の CSP を継承する |
| 天気の geolocation | `Permissions-Policy` は変えない |
| `style-src` | カードは script-src の厳格化。`style-src 'self' 'unsafe-inline'` は残す |
| reCAPTCHA / gstatic | `strict-dynamic` がある CSP3 では、nonce 付きスクリプトが後から読むスクリプトはホスト許可を見ない。ホスト一覧は `script-src` から外す |

## 決めたこと

推奨案を採用する。ユーザー確認はしない（feature-queue の方針）。

1. **付与場所**: 文書の CSP は `src/proxy.ts` の `proxy` だけが応答へ付ける。`/:path*` の静的ヘッダーから `Content-Security-Policy` を外す。両方に載せると応答に CSP が 2 本残る。ブラウザは複数ポリシーの積を適用するので、静的側の `'unsafe-inline'` だけがインラインを許すことはない。ただし完了条件は「応答の script-src が nonce ベース」であり、`unsafe-inline` を含む静的ポリシーが同じ応答に残ると、その条件をヘッダー 1 本で固定できない。
2. **静的ヘッダーに残すもの**: `X-Frame-Options`、`Referrer-Policy`、`X-Content-Type-Options`、`Permissions-Policy`。`/:path*` のまま。クリックジャッキング防止は静的ヘッダーと、文書応答の CSP `frame-ancestors 'none'` の両方で続ける。
3. **ワーカー応答の CSP**: proxy の matcher から `/sw.js` と `/firebase-messaging-sw.js` を外す。`next.config.ts` の `headers()` がこの 2 パスだけに、次の静的 CSP を付ける。`script-src 'self' https://www.gstatic.com`。`'unsafe-inline'` と `'unsafe-eval'` は付けない（`public/sw.js` に `eval` / `importScripts` は無く、FCM ワーカーが要る外部スクリプトは gstatic だけ）。他のディレクティブは文書用と同じ #51 の値。このワーカー用 CSP は nonce ではない。完了条件の「nonce または hash」は、HTML 文書の応答に適用する。ワーカーは静的ファイルで、リクエストごとの nonce をスクリプト自身に書けない。
4. **nonce**: リクエストごとに `crypto.randomUUID()` を base64 にする。リクエストヘッダー `x-nonce` と、リクエスト側・応答側の `Content-Security-Policy` に同じ値を載せる。Next はリクエストの CSP から `'nonce-…'` を読み、自分の script に付ける。
5. **本番の文書 script-src**: `script-src 'self' 'nonce-<値>' 'strict-dynamic'`。`'unsafe-inline'` と `'unsafe-eval'` は付けない。
6. **開発だけ `'unsafe-eval'`**: `NODE_ENV === 'development'` のときだけ文書の script-src の末尾に `'unsafe-eval'` を足す。`next start` と本番ビルドは development ではないので付かない。判定は許可リストで、未設定や `production` や打ち間違いでは付けない（L-462）。
7. **文書の他ディレクティブ**: #51 の値を変えない。`style-src` も `'unsafe-inline'` のまま。ワーカー用 CSP で変えるのは `script-src` だけ。
8. **動的描画**: `src/app/layout.tsx` で `await connection()` を呼び、唯一のページをリクエスト時描画にする。静的プリレンダのまま nonce を付けない。
9. **matcher**: 文書の応答に CSP を付ける。`_next/static`、`_next/image`、`favicon.ico`、`sw.js`、`firebase-messaging-sw.js` と、`next/link` の prefetch は除外する。除外した静的ファイルは script を実行する文書ではない。文書の `/` は matcher に入る。
10. **正本**: 文書用 CSP とワーカー用 CSP の組み立ては `src/lib/securityHeaders.ts` の関数に置く。proxy は文書用の関数を呼ぶ。`next.config.ts` はワーカー用の関数の戻りを 2 パスのヘッダーに載せる。どちらにもポリシー文字列を直書きしない。
11. **検証**: 組み立て関数の期待リテラル完全一致、proxy がリクエストと応答に同じ CSP を載せること、`/:path*` の静的ヘッダーに CSP が無いこと、ワーカー 2 パスの静的 CSP が期待リテラルと一致すること、nonce を変えると script-src の nonce だけが変わること。本番相当の確認は `next build` のあと `next start` で `/` を 2 回取り、応答の CSP が 1 本で、script-src に nonce と `strict-dynamic` があり、`unsafe-inline` と `unsafe-eval` が無く、2 回の nonce が違い、HTML の script に応答の nonce が付いていること。同じ起動で `/firebase-messaging-sw.js` の CSP の script-src が `'self'` と `https://www.gstatic.com` だけで、`unsafe-inline` と `unsafe-eval` と nonce を含まないこと。

## 変更方針

- `buildContentSecurityPolicy(nonce: string, options: { allowUnsafeEval: boolean }): string` と、ワーカー用の `WORKER_CONTENT_SECURITY_POLICY`（または同名の関数）を追加する。
- `SECURITY_HEADERS` から CSP を外し、残りの 4 ヘッダーの完全一致テストを更新する。
- `headers()` は `/:path*` に `SECURITY_HEADERS` を返し、`/sw.js` と `/firebase-messaging-sw.js` にワーカー用 CSP を返す。
- `src/proxy.ts` が nonce を作り、`NODE_ENV === 'development'` のときだけ `allowUnsafeEval` を真にし、リクエストヘッダーと応答ヘッダーに文書用 CSP を載せる。
- layout を async にし、`connection()` を待つ。
- 既存の `securityHeaders` / `nextConfigSecurityHeaders` テストを、`/:path*` から CSP が外れた前提に合わせる。文書用とワーカー用の完全一致は組み立て側のテストへ移す。
- 本番応答の確認スクリプトを `tools/` に置き、`npm run verify` の build のあとで走らせる。サーバーは確認のあと止める。

## 対象外

- `style-src` の nonce 化
- Service Worker 応答を nonce ベースの script-src にすること（ワーカー用の静的 CSP は付ける）
- Report-Only の二重配信
- HSTS
- WebGL 用の許可追加

## 受け入れ条件

1. 本番相当の `/` 応答の CSP は 1 本で、その `script-src` が nonce と `strict-dynamic` を含み、`unsafe-inline` と `unsafe-eval` を含まない。
2. 同じ条件で HTML の script に、その応答の nonce が付く。
3. 2 回の応答で nonce が異なる。
4. #51 の他ディレクティブと、CSP 以外のセキュリティヘッダーは値を変えない。ワーカー 2 パスの script-src は `'self' https://www.gstatic.com` で、`unsafe-inline` と `unsafe-eval` を含まない。
5. 回帰テストが、文書の script-src へ `unsafe-inline` を戻す変更で落ちる。

## 気をつける知見

- **L-1039**: 影響範囲を設計に列挙し、今回の判断を表に固定する。
- **L-187**: nonce・strict-dynamic・unsafe の有無を完全一致とトークン単位で固定する。
- **L-060**: proxy と next.config が、組み立て関数と静的ヘッダー配列を実際に使うことをテストする。
- **L-462**: `unsafe-eval` は `NODE_ENV === 'development'` のときだけ。それ以外は付けない。
