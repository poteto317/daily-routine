# 実装プラン: 不具合報告起票の scrum-board セッション Cookie 認証移行（#108）

- 設計書: `docs/superpowers/specs/2026-12-22-bug-report-scrum-board-session-auth.md`
- 反映知見: L-001（失敗の握りつぶし防止・副次ログアウト失敗方針の明記）、L-002（欠落・不正 Cookie を `null` → 例外に倒す）、L-752（末尾改行除去・識別子 `loginName` のみ `trim()`・`password` は非トリム・下位モジュールでの検証完結）

## Task 1: セッション認証モジュール `scrumBoardSession.ts` と単体テスト（TDD）
- **対象ファイル**:
  - 新規: `firebase-functions/src/bugReport/scrumBoardSession.ts`
  - 新規: `firebase-functions/src/bugReport/__tests__/scrumBoardSession.test.ts`
- **実装内容**:
  - `SCRUM_BOARD_LOGOUT_TIMEOUT_MS = 5_000`
  - `assertScrumBoardBaseUrl(baseUrl: URL): void`（`protocol !== "https:" || baseUrl.username || baseUrl.password` なら `Error("スクラムかんばんの HTTPS URL を設定してください")`）
  - `parseScrumBoardCredentials(credentials: string): { loginName: string; password: string }`
    - `normalized = credentials.replace(/[\r\n]+$/, "")`
    - `separatorIndex = normalized.indexOf(":")`
    - `separatorIndex <= 0` ならエラー
    - `loginName = normalized.slice(0, separatorIndex).trim()`
    - `password = normalized.slice(separatorIndex + 1)`（Trim しない）
    - `!loginName || !password` なら `Error("スクラムかんばんの認証情報が未設定または不正です")`
  - `extractSessionCookie(headers: SetCookieHeadersLike): string | null`
    - `rawCookies = typeof headers.getSetCookie === "function" ? headers.getSetCookie() : []`
    - `rawCookies` が空のときだけ `headers.get("set-cookie")` にフォールバックする
    - 各候補の `;` 区切り先頭要素を `trim()` し、最初の `=` で `name` / `value` に分割
    - `name.trim() === "sb_session"` かつ `value.length > 0 && /^[!\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]+$/.test(value)` なら `"sb_session=" + value` を返す
    - 該当なしは `null`
  - `openScrumBoardSession({ baseUrl, credentials, signal }: { baseUrl: URL; credentials: string; signal: AbortSignal }): Promise<{ cookie: string; close: () => Promise<void> }>`
    - `assertScrumBoardBaseUrl(baseUrl)` と `parseScrumBoardCredentials(credentials)` を通信前に実行
    - `POST new URL("/api/auth/login", baseUrl)`、`Content-Type: application/json`、`body: JSON.stringify({ loginName, password })`、`signal`、`redirect: "error"`
    - `response.status !== 200` なら `Error(\`スクラムかんばんにログインできません (status=${response.status})\`)`（応答本文・資格情報・Cookie なし）
    - `extractSessionCookie(response.headers)` が `null` なら `Error("スクラムかんばんのセッションを取得できません")`
    - `close` は `let closed = false` で冪等化し、`POST new URL("/api/auth/logout", baseUrl)` を `body: "{}"`、`Cookie: cookie`、`Content-Type: application/json`、`redirect: "error"`、`signal: AbortSignal.timeout(SCRUM_BOARD_LOGOUT_TIMEOUT_MS)` でベストエフォート送信（例外・非 2xx は握りつぶす）
- **手順（TDD）**:
  1. `scrumBoardSession.test.ts` を先に作成し失敗を確認する。
     - `parseScrumBoardCredentials`: 正常、`password` 内の `:` 保持、末尾 `\n` / `\r\n` 除去、`loginName` 前後空白・先頭改行除去、`password` の空白のみ・末尾空白保持、空文字・`:` 無し・先頭 `:`・空白のみ `loginName`・空 `password`（`"reporter:"`・`"reporter:\n"`・`"reporter:\r\n"`）・`"\n"` の拒否
     - `extractSessionCookie`: 単一・複数 `Set-Cookie`（先頭 `sb_session` 優先）、`=` を含む値、欠落・空値・空白/改行含む不正値、`getSetCookie` 未実装時および空配列返却時の `get("set-cookie")` フォールバック
     - `openScrumBoardSession`: 不正 `baseUrl` / 不正 `credentials` で未送信、200 + 有効 Cookie で成功（`POST /api/auth/login` の `redirect: "error"` 検証含む）、`status !== 200`（401/500/201）で応答本文および資格情報を露出せず失敗、`Set-Cookie` 欠落・不正値で Cookie 値を露出せず失敗、`close()` の送信内容（`POST /api/auth/logout`, `Cookie`, `body: "{}"`, `redirect: "error"`）・冪等性・例外/非 2xx 握りつぶし
  2. `scrumBoardSession.ts` を実装しテストを通す。

## Task 2: `createScrumBoardItem.ts` のセッション認証移行と結合テスト更新（TDD）
- **対象ファイル**:
  - 変更: `firebase-functions/src/bugReport/createScrumBoardItem.ts`
  - 変更: `firebase-functions/src/bugReport/__tests__/createScrumBoardItem.test.ts`
- **実装内容**:
  - `origin` から `baseUrl = new URL(origin)` を生成し、`assertScrumBoardBaseUrl(baseUrl)` と `projectId` 検証を `fetch` 前に実行する（`credentials` 検証は `openScrumBoardSession` に一本化）。
  - `const signal = AbortSignal.timeout(SCRUM_BOARD_TIMEOUT_MS);` を 1 つ生成。
  - `const session = await openScrumBoardSession({ baseUrl, credentials, signal });`
  - `try { ... } finally { await session.close(); }` 内で、共通オプション `{ headers: { Cookie: session.cookie, "Content-Type": "application/json" }, signal, redirect: "error" }` を使い `GET /api/board?projectId=<projectId>` と `POST /api/items` を呼び出す。
  - `Authorization: Basic` を削除する。
  - 既存の `受付` 列検索・文字数切り詰め・作成応答検証・戻り値 `{ issueNumber, issueUrl }` は維持する。
- **手順（TDD）**:
  1. `createScrumBoardItem.test.ts` をセッション認証フロー（login → board → items → logout）へ更新し、失敗を確認する。
     - `Authorization` ヘッダーが送られず、`Cookie: sb_session=...` が送られ、全 `fetch`（login / board / items / logout）で `redirect: "error"` が指定されること
     - `POST /api/auth/login` に `{ loginName, password }` が送られること（パスワード内 `:`・末尾改行付きケース含む）
     - `origin` / `projectId` / `credentials`（`""`, `"reporter"`, `":password"`, `"reporter:"`, `"reporter:\n"`, `"  :password"`）不正で一切通信しないこと
     - ログイン失敗（401/500/201）や `Set-Cookie` 欠落・不正値時に board / items / logout が呼ばれないこと
     - 列取得失敗・`受付` 列なし・起票失敗・起票応答不一致の各経路でも `finally` で logout が 1 回呼ばれること
     - logout がネットワーク例外や 500 を返しても、本処理の成功結果・本処理の例外が上書きされないこと
     - login・board・items が同一の `AbortSignal` を共有し、logout が別 `AbortSignal` を使うこと
  2. `createScrumBoardItem.ts` を実装しテストを通す。

## Task 3: ドキュメント更新
- **対象ファイル**:
  - `firebase-functions/README.md`（100・104 行目付近の「Basic 認証」を「セッション Cookie 認証（`ユーザー名:パスワード` でログインし、起票後にログアウト）」へ更新）
  - `docs/01-getting-started/SETUP_CHECKLIST.md`（200 行目付近の「かんばんの Basic 認証情報（ユーザー名:パスワード）」を「かんばんのセッション Cookie 認証に使うログイン情報（ユーザー名:パスワード）」へ更新）
  - `docs/02-development/bug-report-secrets-config.md`（14 行目付近の「Basic 認証の情報」「Functions がリクエスト時に Base64 に変換します。」を削除し、`/api/auth/login` へ JSON で送ってセッション Cookie を取得し、起票後にログアウトする説明へ更新）

## Task 4: 検証
以下を実行し、すべてエラー 0・全テスト PASS を確認する:
- `npm test -- firebase-functions/src/bugReport`
- `npm run typecheck:functions`
- `npm --prefix firebase-functions run build`
- `npm run lint`
- `npm run typecheck`
