# CSP nonce script-src Implementation Plan

> 実装中はコミットしない。コミットは後の `/commit-ja` で責務ごとに分ける。

設計: `docs/superpowers/specs/2026-12-12-csp-nonce-script-src-design.md`

## Goal

本番相当の HTML 応答の `script-src` を、リクエストごとの nonce と `strict-dynamic` にし、`'unsafe-inline'` と `'unsafe-eval'` を外す。主要導線が壊れないよう、Service Worker 応答には gstatic を許す静的 CSP を残す。

## Architecture

`src/lib/securityHeaders.ts` が文書用 CSP とワーカー用 CSP を組み立てる。`src/proxy.ts` が nonce を作り、文書用 CSP をリクエストと応答に載せる。`next.config.ts` の `headers()` は CSP 以外の 4 ヘッダーを `/:path*` に載せ、ワーカー用 CSP だけを `/sw.js` と `/firebase-messaging-sw.js` に載せる。`src/app/layout.tsx` は `connection()` を待ち、ページを動的描画にする。本番応答は `tools/verify-csp-nonce.mjs` が `next start` に対して確かめる。

## Tech Stack

Next.js 16 App Router（`proxy.ts`、`connection`）、Jest、Node の確認スクリプト。検証は最後に `npm run verify`。

## Global Constraints

- 文書の本番 `script-src` は `'self' 'nonce-<値>' 'strict-dynamic'`。`'unsafe-inline'` と `'unsafe-eval'` は付けない。ホスト一覧も付けない。
- `'unsafe-eval'` は `process.env.NODE_ENV === "development"` のときだけ、文書の script-src の末尾に足す。それ以外（未設定、`production`、`test`、打ち間違い）では足さない。
- 文書の他ディレクティブは #51 の値のまま。`style-src 'self' 'unsafe-inline'` も変えない。
- ワーカー用 `script-src` は `'self' https://www.gstatic.com`。`'unsafe-inline'`、`'unsafe-eval'`、nonce は付けない。他ディレクティブは文書用と同じ。
- `/:path*` の静的ヘッダーに `Content-Security-Policy` を載せない。文書の CSP は proxy だけが付ける。
- proxy の matcher は `_next/static`、`_next/image`、`favicon.ico`、`sw.js`、`firebase-messaging-sw.js` と prefetch を除外する。
- nonce は `Buffer.from(crypto.randomUUID()).toString("base64")`。
- 実装中はコミットしない。
- 気をつける知見: L-1039（影響範囲は設計の表）、L-187（期待リテラル完全一致とトークン単位）、L-060（proxy と next.config が正本の識別子を使う）、L-462（`unsafe-eval` は development だけ）。

## File map

- 新規: `src/proxy.ts`、`src/lib/__tests__/proxyCsp.test.ts`、`tools/verify-csp-nonce.mjs`、`tools/__tests__/verify-csp-nonce.test.mjs`
- 変更: `src/lib/securityHeaders.ts`、`src/lib/__tests__/securityHeaders.test.ts`、`next.config.ts`、`src/lib/__tests__/nextConfigSecurityHeaders.test.ts`、`src/app/layout.tsx`、`package.json`

## Interfaces

- `buildContentSecurityPolicy(nonce: string, options: { allowUnsafeEval: boolean }): string`
- `WORKER_CONTENT_SECURITY_POLICY: string`
- `SECURITY_HEADERS` は CSP を含まない 4 件。
- `proxy(request: NextRequest): NextResponse` と `config.matcher`。

文書用 CSP（`allowUnsafeEval: false`、nonce は `TESTNONCE`）の期待リテラル:

```
default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; frame-src 'self' https://*.firebaseapp.com https://*.google.com https://apis.google.com; script-src 'self' 'nonce-TESTNONCE' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.cloudfunctions.net wss://*.firebaseio.com https://api.open-meteo.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebaseinstallations.googleapis.com https://fcmregistrations.googleapis.com; worker-src 'self' blob:; form-action 'self'
```

`allowUnsafeEval: true` のときは `script-src` が `'self' 'nonce-TESTNONCE' 'strict-dynamic' 'unsafe-eval'` になる。他は同じ。

ワーカー用 CSP の期待リテラルは、上の文書用で `script-src` だけを `script-src 'self' https://www.gstatic.com` にしたもの。

## Task 1: CSP の組み立て

**Files:** `src/lib/securityHeaders.ts`、`src/lib/__tests__/securityHeaders.test.ts`

- [ ] **Step 1:** `securityHeaders.test.ts` を先に書く。期待リテラルはテストファイルに置き、被テストモジュールの文字列を正本にしない。
  - `buildContentSecurityPolicy("TESTNONCE", { allowUnsafeEval: false })` が文書用の期待リテラルと完全一致する。
  - `allowUnsafeEval: true` の完全一致。末尾だけ `'unsafe-eval'` が増える。
  - `WORKER_CONTENT_SECURITY_POLICY` がワーカー用の期待リテラルと完全一致する。
  - 両 CSP のディレクティブ名の集合が #51 の閉じた一覧と一致し、各値が期待リテラルと一致する。
  - 文書用（eval なし）の script-src に `unsafe-inline`、`unsafe-eval`、`gstatic` が無い。ワーカー用の script-src に `unsafe-inline`、`unsafe-eval`、`nonce-` が無い。`style-src 'self' 'unsafe-inline'` は文書用にもワーカー用にも残る。CSP 全文に `unsafe-inline` が無いことは求めない。
  - nonce を `OTHER` にすると、script-src の nonce だけが変わり、他ディレクティブは同じ。
  - `SECURITY_HEADERS` は CSP を含まず、残る 4 ヘッダーの期待リテラルと全件一致する。`X-Frame-Options` は `DENY`。文書用とワーカー用の CSP は `frame-ancestors 'none'` を含む。
- [ ] **Step 2:** `npm test -- src/lib/__tests__/securityHeaders.test.ts` を実行し、失敗することを確認する。
- [ ] **Step 3:** `securityHeaders.ts` に `buildContentSecurityPolicy` と `WORKER_CONTENT_SECURITY_POLICY` を実装し、`SECURITY_HEADERS` から CSP を外す。コメントの「nonce は #78」は、文書用とワーカー用の役割に書き換える。
- [ ] **Step 4:** 同じテストを再実行し、通ることを確認する。文書用の期待リテラルへ `'unsafe-inline'` を足した変異ではなく、実装の script-src に `'unsafe-inline'` を一時的に足すとテストが落ちることを確認し、元に戻す（L-187）。

## Task 2: next.config の配線

**Files:** `next.config.ts`、`src/lib/__tests__/nextConfigSecurityHeaders.test.ts`

- [ ] **Step 1:** テストを先に書く。
  - `next.config.ts` のソースが `SECURITY_HEADERS` と `WORKER_CONTENT_SECURITY_POLICY` を `./src/lib/securityHeaders` から import する。
  - `headers: SECURITY_HEADERS` があり、ワーカー用ヘッダーの値は `WORKER_CONTENT_SECURITY_POLICY` 識別子を使う。CSP の文字列リテラル（`default-src` や `script-src`）を `next.config.ts` に直書きしない。`headers: [{ key:` という形そのものは、識別子を値に使う正しい配線なので禁じない（L-060）。
  - `headers()` の戻りが次と `toEqual` で一致する。
    - `{ source: "/:path*", headers: SECURITY_HEADERS }`
    - `{ source: "/sw.js", headers: [{ key: "Content-Security-Policy", value: WORKER_CONTENT_SECURITY_POLICY }] }`
    - `{ source: "/firebase-messaging-sw.js", headers: [{ key: "Content-Security-Policy", value: WORKER_CONTENT_SECURITY_POLICY }] }`
  - `/:path*` のヘッダーに `Content-Security-Policy` が無い。
- [ ] **Step 2:** `npm test -- src/lib/__tests__/nextConfigSecurityHeaders.test.ts` を実行し、失敗することを確認する。
- [ ] **Step 3:** `next.config.ts` の `headers()` をその 3 件に変える。webpack など他の設定は変えない。
- [ ] **Step 4:** 同じテストを再実行し、通ることを確認する。

## Task 3: proxy

**Files:** `src/proxy.ts`、`src/lib/__tests__/proxyCsp.test.ts`

- [ ] **Step 1:** テストを先に書く。`proxy` と `config` を `src/proxy.ts` から import する。リクエストは `new NextRequest("http://localhost/")`。
  - 応答の `Content-Security-Policy` が、応答から取り出した nonce で `buildContentSecurityPolicy(nonce, { allowUnsafeEval: false })` と一致する。Jest の `NODE_ENV` は `test` なので eval は付かない。
  - 同じ応答の script-src に `unsafe-inline` と `unsafe-eval` が無い。
  - リクエスト側のヘッダーを見るため、`NextResponse.next` に渡ったリクエストヘッダーを応答から直接は読めない。テストは `proxy` の実装がリクエストヘッダーへ CSP と `x-nonce` を載せたあと `NextResponse.next({ request: { headers } })` を呼ぶことを、ソース検査で固定する。`src/proxy.ts` が `buildContentSecurityPolicy` を import して呼び、CSP 文字列を直書きしない。`x-nonce` と `Content-Security-Policy` をリクエストヘッダーと応答ヘッダーの両方に `set` する。
  - `config.matcher` の source が `_next/static`、`_next/image`、`favicon.ico`、`sw.js`、`firebase-messaging-sw.js` を除外し、prefetch 用の `missing` ヘッダーを持つ。
  - `NODE_ENV` を一時的に `development` にしたときだけ script-src に `unsafe-eval` が付く。`production`、`test`、`staging`、`Development`、および `NODE_ENV` を delete した未設定では付かない。テストのあと `NODE_ENV` を元に戻す（L-462）。
  - 2 回呼ぶと nonce が異なる。
- [ ] **Step 2:** `npm test -- src/lib/__tests__/proxyCsp.test.ts` を実行し、失敗することを確認する。
- [ ] **Step 3:** `src/proxy.ts` を実装する。`crypto.randomUUID()` を base64 にし、`allowUnsafeEval` は `process.env.NODE_ENV === "development"` だけ。
- [ ] **Step 4:** 同じテストを再実行し、通ることを確認する。

## Task 4: 動的描画

**Files:** `src/app/layout.tsx`

- [ ] **Step 1:** `src/app/layout.tsx` のソースに `connection` の import と `await connection()` が無いことを確認する現状を残し、変更後に両方があることを確かめるテストは置かない。layout の描画は本番確認スクリプトが HTML の nonce で見る。
- [ ] **Step 2:** `layout.tsx` を `async` にし、`import { connection } from "next/server"` と、本体先頭の `await connection()` を足す。フォント、プロバイダ、children の構造は変えない。
- [ ] **Step 3:** `src/__tests__/untested-modules-smoke.test.tsx` は layout を import するだけなので、`npm test -- src/__tests__/untested-modules-smoke.test.tsx` が通ることを確認する。

## Task 5: 本番応答の確認

**Files:** `tools/verify-csp-nonce.mjs`、`tools/__tests__/verify-csp-nonce.test.mjs`、`package.json`

- [ ] **Step 1:** 確認スクリプトの判定を関数に分け、`tools/__tests__/verify-csp-nonce.test.mjs` で先に固定する。`node --test` で実行する。
  - 文書の CSP が 1 本で、script-src にその応答の nonce と `strict-dynamic` があり、`unsafe-inline` と `unsafe-eval` が無いこと。
  - HTML の各 `<script` に同じ nonce 属性があること。nonce の無い script があれば失敗。
  - 2 回の nonce が同じなら失敗。
  - ワーカー応答の script-src が `'self' https://www.gstatic.com` で、`unsafe-inline`、`unsafe-eval`、`nonce-` が無いこと。
  - 判定関数は失敗理由を返し、呼び出し側は失敗で非 0 終了する（L-001）。成功を終了コード 0 だけで済ませない。
- [ ] **Step 2:** `node --test tools/__tests__/verify-csp-nonce.test.mjs` を実行し、失敗することを確認する。
- [ ] **Step 3:** `tools/verify-csp-nonce.mjs` を書く。空きポートで `next start` を起動し、準備できるまで `/` を待ち、`/` を 2 回と `/sw.js` と `/firebase-messaging-sw.js` を取る。終わったらサーバーを止める。起動失敗・応答失敗・判定失敗は非 0。
- [ ] **Step 4:** `package.json` に `verify:csp-nonce` を足し、`verify` を `npm run verify:fast && npm run build && npm run verify:csp-nonce && npm run verify:sw-precache` にする。`verify:fast` に `node --test tools/__tests__/verify-csp-nonce.test.mjs` を足す。
- [ ] **Step 5:** 判定テストを再実行し、通ることを確認する。

## Task 6: 検証

- [ ] **Step 1:** `npm run verify` を実行する。lint、typecheck、typecheck:functions、テスト、JST 境界、判定テスト、build、本番 CSP 確認、SW precache が通る。
- [ ] **Step 2:** 失敗したら原因を直して再実行する。通るまで完了にしない。

## 実装時の注意

- `public/sw.js` は build が生成する。確認スクリプトは build のあとに走らせる。
- `firebase-messaging-sw.js` は `generate:fcm-sw` が書く。`build` と `start` がそれを呼ぶ。
- layout の smoke は import だけなので、`connection()` をレンダリングしない。
- proxy の matcher 値は定数にする。変数はビルド時に無視される。
