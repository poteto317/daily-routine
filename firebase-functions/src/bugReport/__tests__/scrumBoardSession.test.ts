/** @jest-environment node */
import {
  extractSessionCookie,
  openScrumBoardSession,
  parseScrumBoardCredentials,
} from "../scrumBoardSession";

const baseUrl = new URL("https://board.example.test");

const makeSignal = () => AbortSignal.timeout(5_000);

describe("parseScrumBoardCredentials", () => {
  it("通常のユーザー名:パスワードを分割する", () => {
    expect(parseScrumBoardCredentials("reporter:password")).toEqual({
      loginName: "reporter",
      password: "password",
    });
  });

  it("パスワード内のコロンを保持する", () => {
    expect(parseScrumBoardCredentials("reporter:pa:ss:word")).toEqual({
      loginName: "reporter",
      password: "pa:ss:word",
    });
  });

  it("末尾の LF / CRLF だけを除去する", () => {
    expect(parseScrumBoardCredentials("reporter:password\n")).toEqual({
      loginName: "reporter",
      password: "password",
    });
    expect(parseScrumBoardCredentials("reporter:password\r\n")).toEqual({
      loginName: "reporter",
      password: "password",
    });
    expect(parseScrumBoardCredentials("reporter:password\r\n\n")).toEqual({
      loginName: "reporter",
      password: "password",
    });
  });

  it("loginName の前後空白と先頭改行を除去し、password の空白は保持する", () => {
    expect(parseScrumBoardCredentials("\n  reporter  :  pass word  ")).toEqual({
      loginName: "reporter",
      password: "  pass word  ",
    });
    expect(parseScrumBoardCredentials("reporter:   ")).toEqual({
      loginName: "reporter",
      password: "   ",
    });
  });

  it.each([
    "",
    "\n",
    "reporter",
    ":password",
    "   :password",
    "reporter:",
    "reporter:\n",
    "reporter:\r\n",
  ])("不正な認証情報 %j を拒否する", (raw) => {
    expect(() => parseScrumBoardCredentials(raw)).toThrow(
      /^スクラムかんばんの認証情報が未設定または不正です$/,
    );
  });
});

describe("extractSessionCookie", () => {
  it("単一の Set-Cookie から sb_session を抽出する", () => {
    const headers = new Headers();
    headers.append(
      "set-cookie",
      "sb_session=abc123; Path=/; HttpOnly; SameSite=Lax",
    );
    expect(extractSessionCookie(headers)).toBe("sb_session=abc123");
  });

  it("複数の Set-Cookie から先頭の有効な sb_session を抽出する", () => {
    const headers = new Headers();
    headers.append("set-cookie", "other=1; Path=/");
    headers.append("set-cookie", "sb_session=first=val; HttpOnly");
    headers.append("set-cookie", "sb_session=second; HttpOnly");
    expect(extractSessionCookie(headers)).toBe("sb_session=first=val");
  });

  it("getSetCookie が未実装または空配列のとき headers.get('set-cookie') にフォールバックする", () => {
    const withoutMethod = {
      get: (name: string) =>
        name.toLowerCase() === "set-cookie"
          ? "sb_session=fallback1; HttpOnly"
          : null,
    };
    expect(extractSessionCookie(withoutMethod)).toBe("sb_session=fallback1");

    const emptyArray = {
      getSetCookie: () => [],
      get: (name: string) =>
        name.toLowerCase() === "set-cookie"
          ? "sb_session=fallback2; Path=/"
          : null,
    };
    expect(extractSessionCookie(emptyArray)).toBe("sb_session=fallback2");
  });

  it("先頭の sb_session が無効でも後続の有効な sb_session を抽出する", () => {
    const headers = {
      getSetCookie: () => [
        "sb_session=; Max-Age=0; Path=/",
        "sb_session=valid_tok; HttpOnly",
      ],
      get: () => null,
    };
    expect(extractSessionCookie(headers)).toBe("sb_session=valid_tok");
  });

  it.each([
    ["Set-Cookie なし", []],
    ["別 Cookie のみ", ["other=value; Path=/"]],
    ["値が空", ["sb_session=; Path=/"]],
    ["空白を含む不正値", ["sb_session=bad value; Path=/"]],
    ["LF を含む不正値", ["sb_session=bad\nvalue; Path=/"]],
    ["CR を含む不正値", ["sb_session=bad\rvalue; Path=/"]],
    ["制御文字を含む不正値", ["sb_session=bad\x00value; Path=/"]],
    ["カンマを含む不正値", ["sb_session=abc,other=1; Path=/"]],
    ["引用符を含む不正値", ['sb_session="quoted"; Path=/']],
    ["バックスラッシュを含む不正値", ["sb_session=a\\b; Path=/"]],
    ["DEL 文字を含む不正値", ["sb_session=a\x7fb; Path=/"]],
    ["非 ASCII 文字を含む不正値", ["sb_session=あ; Path=/"]],
    ["接頭辞付き別 Cookie 名", ["my_sb_session=tok; Path=/"]],
    ["接尾辞付き別 Cookie 名", ["sb_session_id=tok; Path=/"]],
    ["大文字の Cookie 名", ["SB_SESSION=tok; Path=/"]],
  ])("無効なケース（%s）では null を返す", (_, values) => {
    const headers = {
      getSetCookie: () => values,
      get: () => (values.length > 0 ? values[0] : null),
    };
    expect(extractSessionCookie(headers)).toBeNull();
  });
});

describe("openScrumBoardSession", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    "http://board.example.test",
    "https://reporter@board.example.test",
    "https://:password@board.example.test",
  ])("不正な baseUrl %s では通信しない", async (origin) => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;
    await expect(
      openScrumBoardSession({
        baseUrl: new URL(origin),
        credentials: "reporter:password",
        signal: makeSignal(),
      }),
    ).rejects.toThrow(/^スクラムかんばんの HTTPS URL を設定してください$/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("不正な credentials では通信しない", async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;
    await expect(
      openScrumBoardSession({
        baseUrl,
        credentials: "reporter:\n",
        signal: makeSignal(),
      }),
    ).rejects.toThrow(/^スクラムかんばんの認証情報が未設定または不正です$/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("200 応答と有効な sb_session Cookie でセッションを開き、close で冪等にログアウトする（並行呼び出しも完了を待つ）", async () => {
    const loginHeaders = new Headers();
    loginHeaders.append("set-cookie", "sb_session=tok_123; HttpOnly");
    let resolveLogout!: (res: Response) => void;
    const logoutDeferred = new Promise<Response>((resolve) => {
      resolveLogout = resolve;
    });
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        new Response("{}", { status: 200, headers: loginHeaders }),
      )
      .mockReturnValueOnce(logoutDeferred);
    global.fetch = fetchMock;
    const signal = makeSignal();

    const session = await openScrumBoardSession({
      baseUrl,
      credentials: " reporter :pass:word\r\n",
      signal,
    });
    expect(session.cookie).toBe("sb_session=tok_123");
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      new URL("https://board.example.test/api/auth/login"),
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginName: "reporter", password: "pass:word" }),
        signal,
        redirect: "error",
      }),
    );

    let firstDone = false;
    let secondDone = false;
    const firstClose = session.close().then(() => {
      firstDone = true;
    });
    const secondClose = session.close().then(() => {
      secondDone = true;
    });
    await Promise.resolve();
    expect(firstDone).toBe(false);
    expect(secondDone).toBe(false);

    resolveLogout(new Response("{}", { status: 200 }));
    await Promise.all([firstClose, secondClose]);
    await session.close();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [logoutUrl, logoutInit] = fetchMock.mock.calls[1];
    expect(logoutUrl).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
    expect(logoutInit).toEqual(
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: "sb_session=tok_123",
        },
        body: "{}",
        redirect: "error",
      }),
    );
    expect(logoutInit.signal).toBeInstanceOf(AbortSignal);
    expect(logoutInit.signal).not.toBe(signal);
  });

  it.each([401, 500, 201])(
    "ログイン応答が status=%i のときは本文や資格情報を露出せず失敗する",
    async (status) => {
      global.fetch = jest
        .fn()
        .mockResolvedValueOnce(
          new Response("secret body reporter:my-secret", { status }),
        );
      await expect(
        openScrumBoardSession({
          baseUrl,
          credentials: "reporter:my-secret",
          signal: makeSignal(),
        }),
      ).rejects.toThrow(
        new RegExp(`^スクラムかんばんにログインできません \\(status=${status}\\)$`),
      );
    },
  );

  it.each([
    ["Set-Cookie 欠落", new Headers()],
    [
      "sb_session 不正値",
      new Headers({ "set-cookie": "sb_session=bad value; HttpOnly" }),
    ],
  ])("%s のときは Cookie 値を露出せず失敗する", async (_, headers) => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 200, headers }));
    await expect(
      openScrumBoardSession({
        baseUrl,
        credentials: "reporter:my-secret",
        signal: makeSignal(),
      }),
    ).rejects.toThrow(/^スクラムかんばんのセッションを取得できません$/);
  });

  it("close() は例外や非 2xx 応答を握りつぶす", async () => {
    const loginHeaders = new Headers({ "set-cookie": "sb_session=tok_1" });
    const fetchMock1 = jest
      .fn()
      .mockResolvedValueOnce(
        new Response("{}", { status: 200, headers: loginHeaders }),
      )
      .mockRejectedValueOnce(new Error("network down"));
    global.fetch = fetchMock1;

    const session1 = await openScrumBoardSession({
      baseUrl,
      credentials: "reporter:password",
      signal: makeSignal(),
    });
    await expect(session1.close()).resolves.toBeUndefined();
    expect(fetchMock1).toHaveBeenCalledTimes(2);
    expect(fetchMock1.mock.calls[1][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );

    const fetchMock2 = jest
      .fn()
      .mockResolvedValueOnce(
        new Response("{}", { status: 200, headers: loginHeaders }),
      )
      .mockResolvedValueOnce(new Response("err", { status: 500 }));
    global.fetch = fetchMock2;
    const session2 = await openScrumBoardSession({
      baseUrl,
      credentials: "reporter:password",
      signal: makeSignal(),
    });
    await expect(session2.close()).resolves.toBeUndefined();
    expect(fetchMock2).toHaveBeenCalledTimes(2);
    expect(fetchMock2.mock.calls[1][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
  });
});
