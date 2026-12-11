# 設計: 本番 Web のクリックジャッキング防止とベースライン CSP

かんばん: [#51](https://scrum-board-ajs5phscdq-an.a.run.app/items/51?project=8)  
関連（切り出し）: [#78](https://scrum-board-ajs5phscdq-an.a.run.app/items/78?project=8)（nonce／hash の script-src 厳格化）

## 背景

本番（Vercel: `daily-routine-murex.vercel.app`）の Next.js アプリに `headers()` がなく、`Content-Security-Policy`・`X-Frame-Options`・`frame-ancestors`・`Permissions-Policy` がリポジトリ内に存在しない。攻撃者ページが本アプリを iframe で重ね、ログイン中ユーザーに操作を誘導できる（クリックジャッキング）。管理者のアカウント削除など破壊的操作も対象になりうる。

## 決めたこと（推奨案を採用）

1. **付与場所**: `next.config.ts` の `headers()` で全ルート（`source: "/:path*"`）に付与する。デモ／本番は Vercel 上の Next なので、ここが正本。`firebase.json` の hosting は今回触らない（Functions 用の設定が主で、Web 本番の経路ではない）。
2. **クリックジャッキング**: `X-Frame-Options: DENY` と CSP の `frame-ancestors 'none'` を両方入れる（古い UA と現行 CSP の両方をカバー）。本アプリを他サイトの iframe に埋め込まれないことが目的であり、本アプリ側が Firebase Auth 用 iframe を開くことは `frame-src` で許可する（`frame-ancestors` とは別ディレクティブ）。
3. **今回の CSP 範囲（ベースライン）**: 1 本の `Content-Security-Policy` を返し、ディレクティブの閉じた一覧は次で固定する（これ以外を足さない。厳格化は #78）。
   - `default-src 'self'`
   - `base-uri 'self'`
   - `object-src 'none'`
   - `frame-ancestors 'none'`
   - `frame-src 'self' https://*.firebaseapp.com https://*.google.com https://apis.google.com`
   - `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.gstatic.com https://www.googleapis.com https://apis.google.com`
   - `style-src 'self' 'unsafe-inline'`
   - `img-src 'self' data: blob: https:`
   - `font-src 'self' data:`
   - `connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.cloudfunctions.net wss://*.firebaseio.com https://api.open-meteo.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebaseinstallations.googleapis.com https://fcmregistrations.googleapis.com`
   - `worker-src 'self' blob:`
   - `form-action 'self'`
   - `script-src` に `'unsafe-inline'` / `'unsafe-eval'` が残ることは許容し、**nonce／hash 厳格化は #78 に委譲**（L-1039）
   - Firebase Auth の `/__/auth/iframe`（`authDomain`＝`*.firebaseapp.com`）と Google 系の認証 iframe は **#51 のベースライン `frame-src` で許可**する（#78 の script 厳格化に寄せない）
4. **その他ヘッダー**:
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `X-Content-Type-Options: nosniff`
   - `Permissions-Policy`: `geolocation=(self)`（天気の現在地取得のため）、`camera=()`、`microphone=()`、`payment=()`
5. **検証**: ヘッダー定義は `src/` 配下の単一モジュール（例: `src/lib/securityHeaders.ts`）に置き、`next.config.ts` の `headers()` がそれを読む。テストは次をすべて固定する。
   - (a) 定義モジュールの各ヘッダー値が「決めたこと」と完全一致（R1〜R5・R7）
   - (b) `next.config` が同じモジュールを import し、`source` が `/:path*` であること、および `headers()` が返す配列が定義モジュールの全エントリと同一（キーも値も。部分コピーや別リテラルは不可）（R5b / L-060）
   - (c) CSP 以外のヘッダーも値の完全一致で守り、`Referrer-Policy` の緩和、`X-Content-Type-Options` 削除、`Permissions-Policy` で `geolocation` を空／`camera` を開く変異で落ちる（L-187）
   - 手動／本番確認は Test plan に残す（Vercel プロジェクト設定の上書き有無は未確認のまま、アプリ側で必ず付ける）
6. **やらないこと**: middleware での nonce 注入、Report-Only 二重配信、HSTS（Vercel／TLS 終端に委譲）、`firebase.json` headers、厳格 `script-src`（#78）。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | 全パス応答（`/:path*`）に `X-Frame-Options: DENY` が付く |
| R2 | 同じ応答の CSP に `frame-ancestors 'none'` が含まれる |
| R3 | CSP に `default-src 'self'`・`object-src 'none'`・`base-uri 'self'`・`frame-src`（決めたこと 3 の値）が含まれる |
| R4 | `Referrer-Policy`・`X-Content-Type-Options`・`Permissions-Policy` が決めたこと 4 の値と完全一致する |
| R5 | 定義の退行をテストが検知する（キー削除、`DENY`→`SAMEORIGIN`、`default-src` 削除、CSP 以外ヘッダーの値緩和） |
| R5b | `next.config.ts` が定義モジュールを import し、`source: "/:path*"` かつ `headers` 配列が定義と全件同一であることをテストが固定する |
| R6 | 厳格 nonce CSP は #78 の完了条件とし、本カードの完了条件からは外す |
| R7 | ベースライン CSP 文字列は「決めたこと 3」の閉じた一覧と一致する（勝手に広げない） |

## 完了条件（#51）

- `next.config.ts` が定義モジュール経由で上記ヘッダーを `/:path*` に付く
- 回帰テストが R1〜R5・R5b・R7 を固定する
- iframe 埋め込み（他サイト→本アプリ）は `frame-ancestors` / `X-Frame-Options` によりブロックされる想定を文書とテストで示す
- #78 が Todo として起票済みで、カード本文に L-1039 の影響範囲一覧（下記）が書かれている

## 知見（手順 4）

- L-1039: frame-ancestors 先行と完全 CSP の切り出し。切り出し先カード本文に影響範囲を列挙する
- L-187: ヘッダー／CSP の退行を変異耐性テストで固定（値の完全一致とトークン単位の緩和）
- L-060: ヘッダー組み立てを別モジュールにする場合、`next.config` からの配線（パス・全件同一）を落とさない
- L-021: Firestore／Storage セキュリティルールの create 条件検査の話。本カードは rules を変更しないため **対象外**（ヘッダー退行は L-187 で扱う）

## 影響範囲一覧（#78 カード本文にも記載・L-1039）

#51 のベースライン許可リストは「決めたこと 3」が正本。#78 で nonce／hash 化するときに再点検する対象:

- Next.js App Router のインライン／bundler スクリプト（`'unsafe-inline'` / `'unsafe-eval'` 依存）
- WebGL の有無（現状アプリに WebGL 必須画面は無し。追加時は `script-src` / `worker-src` を見直す）
- Workbox `public/sw.js` と FCM `public/firebase-messaging-sw.js`（`worker-src` / `script-src`、gstatic の `importScripts`）
- `data:` / `blob:` 画像と外部 `https:` 画像（`img-src`）
- Open-Meteo・Firebase・Google API の `connect-src`（HTTP と `wss://*.firebaseio.com`）
- Firebase Auth の iframe（`frame-src` の `*.firebaseapp.com` / Google）。`about:blank` / `srcdoc` の子 iframe は親 CSP を継承する
- 天気の `navigator.geolocation`（Permissions-Policy）
