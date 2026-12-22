/** ログアウト送信に使う独立したタイムアウト */
export const SCRUM_BOARD_LOGOUT_TIMEOUT_MS = 5_000;

const SESSION_COOKIE_NAME = "sb_session";
// RFC 6265 cookie-octet 相当（Base64 値のため `=` は許可し、制御文字・空白・`"`・`,`・`;`・`\` を除外）
const SESSION_COOKIE_VALUE_PATTERN = /^[!\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]+$/;

export interface ScrumBoardCredentials {
  loginName: string;
  password: string;
}

export interface ScrumBoardSession {
  cookie: string;
  /** ベストエフォートでログアウトする。複数回呼んでも送信は 1 回のみ */
  close: () => Promise<void>;
}

/**
 * スクラムかんばんの接続先 URL が HTTPS かつ userinfo を含まないことを検証する。
 */
export const assertScrumBoardBaseUrl = (baseUrl: URL): void => {
  if (baseUrl.protocol !== "https:" || baseUrl.username || baseUrl.password) {
    throw new Error("スクラムかんばんの HTTPS URL を設定してください");
  }
};

/**
 * `ユーザー名:パスワード` 形式の Secret 文字列を検証して分割する。
 * - 末尾の改行（\r / \n）を除去する。
 * - 識別子（loginName）のみ前後空白・先頭改行を除去する。
 * - パスワードは空白有意として Trim せず、内部のコロンも保持する。
 */
export const parseScrumBoardCredentials = (
  credentials: string,
): ScrumBoardCredentials => {
  const normalized = credentials.replace(/[\r\n]+$/, "");
  const separatorIndex = normalized.indexOf(":");
  if (separatorIndex <= 0) {
    throw new Error("スクラムかんばんの認証情報が未設定または不正です");
  }
  const loginName = normalized.slice(0, separatorIndex).trim();
  const password = normalized.slice(separatorIndex + 1);
  if (!loginName || !password) {
    throw new Error("スクラムかんばんの認証情報が未設定または不正です");
  }
  return { loginName, password };
};

export interface SetCookieHeadersLike {
  get: (name: string) => string | null;
  getSetCookie?: () => string[];
}

/**
 * 応答ヘッダーの Set-Cookie から有効な `sb_session=<value>` を 1 つ抽出する。
 * 見つからない・形式が不正な場合は null を返す。
 */
export const extractSessionCookie = (
  headers: SetCookieHeadersLike,
): string | null => {
  const rawCookies =
    typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
  let candidates = rawCookies;
  if (candidates.length === 0) {
    const fallback = headers.get("set-cookie");
    candidates = fallback ? [fallback] : [];
  }

  for (const header of candidates) {
    const pair = header.split(";", 1)[0]?.trim();
    if (!pair) continue;
    const eqIndex = pair.indexOf("=");
    if (eqIndex <= 0) continue;
    const name = pair.slice(0, eqIndex).trim();
    const value = pair.slice(eqIndex + 1);
    if (
      name === SESSION_COOKIE_NAME &&
      value.length > 0 &&
      SESSION_COOKIE_VALUE_PATTERN.test(value)
    ) {
      return `${SESSION_COOKIE_NAME}=${value}`;
    }
  }
  return null;
};

/**
 * スクラムかんばんへセッション Cookie 認証でログインし、後始末用 close() を返す。
 * 資格情報・セッション Cookie・応答本文はエラーメッセージへ含めない。
 */
export const openScrumBoardSession = async ({
  baseUrl,
  credentials,
  signal,
}: {
  baseUrl: URL;
  credentials: string;
  signal: AbortSignal;
}): Promise<ScrumBoardSession> => {
  assertScrumBoardBaseUrl(baseUrl);
  const { loginName, password } = parseScrumBoardCredentials(credentials);

  const response = await fetch(new URL("/api/auth/login", baseUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ loginName, password }),
    signal,
    redirect: "error",
  });
  await response.body?.cancel().catch(() => {});
  if (response.status !== 200) {
    throw new Error(
      `スクラムかんばんにログインできません (status=${response.status})`,
    );
  }

  const cookie = extractSessionCookie(response.headers);
  if (!cookie) {
    throw new Error("スクラムかんばんのセッションを取得できません");
  }

  let closePromise: Promise<void> | null = null;
  const close = (): Promise<void> => {
    if (closePromise) return closePromise;
    closePromise = (async () => {
      try {
        const logoutResponse = await fetch(
          new URL("/api/auth/logout", baseUrl),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: cookie,
            },
            body: "{}",
            signal: AbortSignal.timeout(SCRUM_BOARD_LOGOUT_TIMEOUT_MS),
            redirect: "error",
          },
        );
        await logoutResponse.body?.cancel().catch(() => {});
      } catch {
        // ベストエフォート: ログアウト失敗で本処理の結果・例外を上書きしない
      }
    })();
    return closePromise;
  };

  return { cookie, close };
};
