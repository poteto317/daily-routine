# 設計書: 不具合報告起票の scrum-board セッション Cookie 認証移行（#108）

## 1. 背景と原因

- カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/108?project=8 （「不具合報告がここに届いていない」）
- Firestore `bugReports/xED1vpFo2RedET3qoQci`（2026-12-22 02:42:31Z）に以下が記録されていた:
  - `status`: `"error"`
  - `errorMessage`: `"スクラムかんばんの列を取得できません (status=401)"`
- `firebase-functions/src/bugReport/createScrumBoardItem.ts` が `Authorization: Basic ...` ヘッダーで `GET /api/board?projectId=8` を呼び出しているが、scrum-board（Cloud Run）は Basic 認証を廃止し、セッション Cookie 認証へ移行済みである（`curl --netrc` で `401` になることを確認済み）。
- そのため、`onBugReportCreated` が起動しても列取得の段階で常に `401` で失敗し、かんばんにカードが作成されていなかった。

## 2. 目的と範囲

### 対象
- `firebase-functions/src/bugReport/` の scrum-board 認証処理を、Basic 認証からセッション Cookie 認証へ切り替える。
- 関連する単体テストおよび「Basic 認証」と記載されたドキュメントを更新する。

### 非対象
- 本番へのデプロイ（`firebase deploy --only functions:onBugReportCreated` は完了報告で案内するのみ）。
- `ANTHROPIC_API_KEY` の更新（同ログに `api_error(status=401)` が見られたが、フォールバック起票は続行されるため直接原因ではない）。
- `SCRUM_BOARD_CREDENTIALS` の Secret 形式変更（既存の `ユーザー名:パスワード` 形式を維持する）。
- 既に `status: "error"` になった既存ドキュメントの再処理。

## 3. 決めたこと（認証仕様とモジュール構成）

### 3.1 セッション認証フロー
scrum-board の現行セッション認証仕様（`dev-flow-kit/scripts/scrum-board/board_session.py` とエンドポイント・入出力形式を合わせる）に準拠する。`origin` の検証は既存の `createScrumBoardItem.ts`（`https:` かつ userinfo 無し）を維持する。

1. **資格情報検証と送信前パース**（`parseScrumBoardCredentials`）
   - 入力は既存の `SCRUM_BOARD_CREDENTIALS`（`ユーザー名:パスワード` 形式）。
   - 末尾の連続する `\r` / `\n`（`/[\r\n]+$/`）を除去する。
   - 最初の `:` で分割する（パスワード内に `:` が含まれても保持する）。
   - `loginName` は識別子として `trim()` し、前後空白・先頭改行を除去する。`password` は L-752 の例外どおり空白有意として Trim しない（入力末尾の `/[\r\n]+$/` 除去のみ）。
   - `:` が無い・先頭にある（`separatorIndex <= 0`）、トリム後の `loginName` が空、または `password.length === 0` のいずれかなら `Error("スクラムかんばんの認証情報が未設定または不正です")` を投げる。
   - 戻り値は `{ loginName: rawLoginName.trim(), password }` とする。
2. **ログイン**（`POST /api/auth/login`）
   - ヘッダー: `Content-Type: application/json`
   - ボディ: `JSON.stringify({ loginName, password })`
   - オプション: `signal`（`createScrumBoardItem` で 1 つ生成した `AbortSignal.timeout(30_000)` をログイン・列取得・起票で共有し、合計上限を 30 秒とする）, `redirect: "error"`
   - `response.status !== 200` の場合（`board_session.py` と同様に `200` のみを成功とする）: `Error(\`スクラムかんばんにログインできません (status=${response.status})\`)` を投げる。応答本文・資格情報は含めない。
   - `Set-Cookie` ヘッダーから `sb_session` を抽出する（`extractSessionCookie`）。
     - `typeof headers.getSetCookie === "function"` の場合は `headers.getSetCookie()` を使い、空なら `headers.get("set-cookie")`（単一ヘッダー文字列）にフォールバックする（Node 24 の `Headers` は `getSetCookie()` で全件返るため、フォールバックではカンマ結合の分解はしない）。
     - 各ヘッダー文字列の先頭 `;` 区切りを `trim()` し、最初の `=` で `name` と `value` に分割する。`name.trim() === "sb_session"` かつ `value` が空でなく RFC 6265 の `cookie-octet` 相当（`/^[!\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]+$/`。`=` は Base64 値のため許可し、制御文字・空白・`"`・`,`・`;`・`\` を除外）を満たす場合のみ `"sb_session=" + value` を返す（先頭一致を採用）。
     - 見つからない場合は `Error("スクラムかんばんのセッションを取得できません")` を投げる。
3. **API 呼び出し**（`try` ブロック内）
   - `GET /api/board?projectId=<projectId>` と `POST /api/items` に `Cookie: <cookie>`、`Content-Type: application/json`、共有の `signal`、`redirect: "error"` を付ける。
   - `Authorization: Basic ...` は一切送らない。
   - 既存の `受付` 列検索・タイトル／説明の文字数切り詰め・作成応答検証・戻り値 `{ issueNumber, issueUrl }` は変更しない。
4. **ログアウト**（`finally` ブロック内）
   - `POST /api/auth/logout` にボディ `{}`、`Cookie: <cookie>`、`Content-Type: application/json`、`redirect: "error"`、独立タイムアウト `AbortSignal.timeout(5_000)` で送信する。
   - 例外および非 2xx 応答は握りつぶし、本処理の戻り値や例外を上書きしない（ベストエフォート）。`board_session.py` と同様にログアウト失敗の観測は今回非対象とし、Cookie 値や応答本文をログ・エラーへ出さない。`close()` は冪等とし、2 回目以降は何もせず `Promise<void>` を返す。

### 3.2 ファイル構成と責務
- 新規: `firebase-functions/src/bugReport/scrumBoardSession.ts`
  - `assertScrumBoardBaseUrl(baseUrl: URL): void`
  - `parseScrumBoardCredentials(credentials: string): { loginName: string; password: string }`
  - `extractSessionCookie(headers: SetCookieHeadersLike): string | null`
  - `openScrumBoardSession({ baseUrl, credentials, signal }): Promise<{ cookie: string; close: () => Promise<void> }>`（`baseUrl: URL` を検証し、`credentials: string` を自身で `parseScrumBoardCredentials` して完結させる。呼び出し側の事前検証に暗黙依存しない）
- 変更: `firebase-functions/src/bugReport/createScrumBoardItem.ts`
  - `origin`・`projectId` 検証を実施（`credentials` の検証・パースは `openScrumBoardSession` に一本化し、二重検証しない）
  - 共有 `signal = AbortSignal.timeout(SCRUM_BOARD_TIMEOUT_MS)` を生成し、`openScrumBoardSession({ baseUrl, credentials, signal })` を呼び出し、`try / finally` 内で `GET /api/board`・`POST /api/items` を実行
- テスト:
  - `firebase-functions/src/bugReport/__tests__/scrumBoardSession.test.ts`（純関数とログイン／ログアウト単体）
  - `firebase-functions/src/bugReport/__tests__/createScrumBoardItem.test.ts`（全体の認証フロー・異常系・`finally` ログアウト）
- ドキュメント:
  - `firebase-functions/README.md`
  - `docs/01-getting-started/SETUP_CHECKLIST.md`
  - `docs/02-development/bug-report-secrets-config.md`

## 4. セキュリティとエラー方針

- `origin` は `https:` かつ userinfo 無しであることを送信前に検証する。
- 全 `fetch` で `redirect: "error"` を指定し、リダイレクト先への資格情報・Cookie 漏えいを防ぐ。
- エラーメッセージおよびログに資格情報・`sb_session` Cookie 値・応答本文を含めない。
- ログイン失敗や `sb_session` 欠落を握りつぶさず明示的に例外化する（L-001 / L-002）。
- `SCRUM_BOARD_CREDENTIALS` の末尾改行を除去し、識別子（`loginName`）は `trim()`、`password` は空白有意として Trim せず、空の `loginName` / `password` を送信前に拒否する（L-752）。

## 5. 受け入れ条件・検証方法

- 末尾 `\n` / `\r\n` 付き `SCRUM_BOARD_CREDENTIALS` から改行を除いてログインできること。
- `loginName` の前後空白・先頭改行が除去されて送信され、空白のみなら送信せずエラーになること。
- `password` は空白のみ・末尾空白を Trim せずそのまま送信し、空文字なら送信せずエラーになること。
- `:` 無し・先頭 `:`・空文字では一切通信せずエラーになること。
- `createScrumBoardItem` が `Authorization` ヘッダーを送らず、ログイン→列取得→起票→ログアウトの順で動作すること。
- ログイン失敗（401/500・非 200 の 201 等）や `Set-Cookie` 欠落・不正値時に列取得・起票・ログアウトを呼ばず、適切なエラーを投げること。
- 列取得失敗・起票失敗・応答検証失敗時（受付列なし・起票応答の不一致など）も `finally` でログアウトが呼ばれ、ログアウト失敗（例外および非 2xx 応答）が本処理の結果・例外を上書きしないこと。
- 以下の検証コマンドがすべて通ること:
  - `npm test -- firebase-functions/src/bugReport`
  - `npm run typecheck:functions`
  - `npm --prefix firebase-functions run build`
  - `npm run lint`
  - `npm run typecheck`
