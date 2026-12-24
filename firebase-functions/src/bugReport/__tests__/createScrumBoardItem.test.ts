/** @jest-environment node */
import { createScrumBoardItem } from "../createScrumBoardItem";

const params = {
  credentials: "reporter:password",
  projectId: 8,
  origin: "https://board.example.test",
  content: { title: "😀".repeat(201), body: "改善提案と添付画像" },
};

const loginOkResponse = (cookie = "sb_session=session-token-1") =>
  new Response("{}", {
    status: 200,
    headers: new Headers({ "set-cookie": `${cookie}; Path=/; HttpOnly` }),
  });

const logoutOkResponse = () => new Response("{}", { status: 200 });

describe("createScrumBoardItem", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("セッション認証でログイン→列取得→起票→ログアウトの順に実行し、公開番号と詳細 URL を返す", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse("sb_session=tok-abc"))
      .mockResolvedValueOnce(
        Response.json({
          columns: [
            { name: "Doing", id: 2 },
            { name: "受付", id: 1 },
          ],
        }),
      )
      .mockResolvedValueOnce(
        Response.json(
          { id: 242, number: 17, projectId: 8, columnId: 1 },
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = fetchMock;

    await expect(
      createScrumBoardItem({
        ...params,
        content: { ...params.content, body: "あ".repeat(9999) + "😀末" },
        credentials: "reporter:pa:ssword\r\n",
      }),
    ).resolves.toEqual({
      issueNumber: 17,
      issueUrl: "https://board.example.test/items/17?project=8",
    });

    expect(fetchMock).toHaveBeenCalledTimes(4);
    const [loginUrl, loginInit] = fetchMock.mock.calls[0];
    const [boardUrl, boardInit] = fetchMock.mock.calls[1];
    const [itemsUrl, itemsInit] = fetchMock.mock.calls[2];
    const [logoutUrl, logoutInit] = fetchMock.mock.calls[3];

    expect(loginUrl).toEqual(
      new URL("https://board.example.test/api/auth/login"),
    );
    expect(loginInit).toEqual(
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginName: "reporter", password: "pa:ssword" }),
        redirect: "error",
      }),
    );

    expect(boardUrl).toEqual(
      new URL("https://board.example.test/api/board?projectId=8"),
    );
    expect(boardInit.headers).toEqual({
      Cookie: "sb_session=tok-abc",
      "Content-Type": "application/json",
    });
    expect(boardInit.headers.Authorization).toBeUndefined();
    expect(boardInit.redirect).toBe("error");

    expect(itemsUrl).toEqual(new URL("https://board.example.test/api/items"));
    expect(itemsInit).toEqual(
      expect.objectContaining({
        method: "POST",
        headers: {
          Cookie: "sb_session=tok-abc",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          projectId: 8,
          columnId: 1,
          title: "😀".repeat(200),
          description: "あ".repeat(9999) + "😀",
        }),
        redirect: "error",
      }),
    );
    expect(itemsInit.headers.Authorization).toBeUndefined();

    expect(logoutUrl).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
    expect(logoutInit).toEqual(
      expect.objectContaining({
        method: "POST",
        headers: {
          Cookie: "sb_session=tok-abc",
          "Content-Type": "application/json",
        },
        body: "{}",
        redirect: "error",
      }),
    );

    // login / board / items は同じ AbortSignal を共有し、logout は別シグナルを使う
    expect(loginInit.signal).toBeInstanceOf(AbortSignal);
    expect(boardInit.signal).toBe(loginInit.signal);
    expect(itemsInit.signal).toBe(loginInit.signal);
    expect(logoutInit.signal).toBeInstanceOf(AbortSignal);
    expect(logoutInit.signal).not.toBe(loginInit.signal);
  });

  it("Todo 列と受付の列がある場合は受付の列に作成する", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(
        Response.json({
          columns: [
            { name: "Todo", id: 1 },
            { name: "受付", id: 5 },
          ],
        }),
      )
      .mockResolvedValueOnce(
        Response.json(
          { number: 17, projectId: 8, columnId: 5 },
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = fetchMock;

    await createScrumBoardItem(params);

    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toMatchObject({
      columnId: 5,
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("Todo 列だけのボードには起票せず、ログアウトする", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(
        Response.json({ columns: [{ name: "Todo", id: 1 }] }),
      )
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = fetchMock;

    await expect(createScrumBoardItem(params)).rejects.toThrow("受付の列");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
  });

  it("受付の列を解決できなければ作成せず、ログアウトする", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(Response.json({ columns: [] }))
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = fetchMock;
    await expect(createScrumBoardItem(params)).rejects.toThrow("受付の列");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
  });

  it("列取得のJSONが壊れていても内容を露出せず起票せずに終了する", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(new Response("private response"))
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = fetchMock;

    await expect(createScrumBoardItem(params)).rejects.toThrow(
      /^スクラムかんばんに有効な受付の列がありません$/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
  });

  it("作成が拒否されたら応答本文を破棄して露出せず再送せず、ログアウトする", async () => {
    const errorResponse = new Response("private response", { status: 403 });
    const cancelSpy = jest.spyOn(errorResponse.body!, "cancel");
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(
        Response.json({ columns: [{ name: "受付", id: 1 }] }),
      )
      .mockResolvedValueOnce(errorResponse)
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = fetchMock;
    await expect(createScrumBoardItem(params)).rejects.toThrow(
      /^スクラムかんばんに起票できません \(status=403\)$/,
    );
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[3][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
  });

  it("列取得・起票の fetch がネットワーク例外やタイムアウトで reject しても未 abort の別シグナルでログアウトする", async () => {
    const boardController = new AbortController();
    const logoutController = new AbortController();
    const timeoutSpy = jest
      .spyOn(AbortSignal, "timeout")
      .mockReturnValueOnce(boardController.signal)
      .mockReturnValueOnce(logoutController.signal);
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockImplementationOnce(async () => {
        boardController.abort(new DOMException("timeout", "TimeoutError"));
        throw boardController.signal.reason;
      })
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = fetchMock;

    try {
      await expect(createScrumBoardItem(params)).rejects.toThrow("timeout");
      expect(fetchMock).toHaveBeenCalledTimes(3);
      const [logoutUrl, logoutInit] = fetchMock.mock.calls[2];
      expect(logoutUrl).toEqual(
        new URL("https://board.example.test/api/auth/logout"),
      );
      expect(logoutInit.signal).toBe(logoutController.signal);
      expect(logoutInit.signal.aborted).toBe(false);
    } finally {
      timeoutSpy.mockRestore();
    }

    const itemsFetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(
        Response.json({ columns: [{ name: "受付", id: 1 }] }),
      )
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = itemsFetchMock;

    await expect(createScrumBoardItem(params)).rejects.toThrow("fetch failed");
    expect(itemsFetchMock).toHaveBeenCalledTimes(4);
    expect(itemsFetchMock.mock.calls[3][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
    expect(itemsFetchMock.mock.calls[3][1].signal.aborted).toBe(false);
  });

  it("作成応答が別プロジェクトなら起票成功として記録せず、ログアウトする", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(
        Response.json({ columns: [{ name: "受付", id: 1 }] }),
      )
      .mockResolvedValueOnce(
        Response.json(
          { number: 17, projectId: 9, columnId: 1 },
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = fetchMock;

    await expect(createScrumBoardItem(params)).rejects.toThrow(
      "起票結果を確認できません",
    );
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[3][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
  });

  it("壊れた作成応答の本文をエラーに含めず、ログアウトする", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(
        Response.json({ columns: [{ name: "受付", id: 1 }] }),
      )
      .mockResolvedValueOnce(new Response("private response", { status: 201 }))
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = fetchMock;

    await expect(createScrumBoardItem(params)).rejects.toThrow(
      /^スクラムかんばんの起票結果を確認できません$/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it.each([401, 500, 201])(
    "ログイン失敗（status=%i）では列取得・起票・ログアウトを呼ばない",
    async (status) => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(new Response("denied", { status }));
      global.fetch = fetchMock;

      await expect(createScrumBoardItem(params)).rejects.toThrow(
        new RegExp(`^スクラムかんばんにログインできません \\(status=${status}\\)$`),
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ["Set-Cookie 欠落", new Headers()],
    [
      "sb_session 不正値",
      new Headers({ "set-cookie": "sb_session=bad value; HttpOnly" }),
    ],
  ])("%s では列取得・起票・ログアウトを呼ばない", async (_, headers) => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 200, headers }));
    global.fetch = fetchMock;

    await expect(createScrumBoardItem(params)).rejects.toThrow(
      /^スクラムかんばんのセッションを取得できません$/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ログアウトが失敗（例外・500）しても本処理の戻り値と例外を上書きしない", async () => {
    const fetchMock1 = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(
        Response.json({ columns: [{ name: "受付", id: 1 }] }),
      )
      .mockResolvedValueOnce(
        Response.json(
          { number: 21, projectId: 8, columnId: 1 },
          { status: 201 },
        ),
      )
      .mockRejectedValueOnce(new Error("logout boom"));
    global.fetch = fetchMock1;

    await expect(createScrumBoardItem(params)).resolves.toEqual({
      issueNumber: 21,
      issueUrl: "https://board.example.test/items/21?project=8",
    });
    expect(fetchMock1).toHaveBeenCalledTimes(4);
    expect(fetchMock1.mock.calls[3][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );

    const fetchMock2 = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(new Response("board fail", { status: 500 }))
      .mockResolvedValueOnce(new Response("logout fail", { status: 500 }));
    global.fetch = fetchMock2;

    await expect(createScrumBoardItem(params)).rejects.toThrow(
      /^スクラムかんばんの列を取得できません \(status=500\)$/,
    );
    expect(fetchMock2).toHaveBeenCalledTimes(3);
    expect(fetchMock2.mock.calls[2][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
  });

  it.each([
    "http://board.example.test",
    "https://reporter@board.example.test",
    "https://:password@board.example.test",
    "https://reporter:password@board.example.test",
  ])("宛先 %s には資格情報を送らない", async (origin) => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;

    await expect(createScrumBoardItem({ ...params, origin })).rejects.toThrow(
      /^スクラムかんばんの HTTPS URL を設定してください$/,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "プロジェクト ID %p では送信しない",
    async (projectId) => {
      const fetchMock = jest.fn();
      global.fetch = fetchMock;

      await expect(
        createScrumBoardItem({ ...params, projectId }),
      ).rejects.toThrow(/^スクラムかんばんのプロジェクト ID が不正です$/);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    "",
    "reporter",
    ":password",
    "  :password",
    "reporter:",
    "reporter:\n",
  ])("認証情報 %j では送信しない", async (credentials) => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;

    await expect(
      createScrumBoardItem({ ...params, credentials }),
    ).rejects.toThrow(/^スクラムかんばんの認証情報が未設定または不正です$/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("列を取得できなければ応答本文を破棄して状態コードだけを伝え、起票せず、ログアウトする", async () => {
    const boardErrorResponse = new Response("private response", {
      status: 500,
    });
    const cancelSpy = jest.spyOn(boardErrorResponse.body!, "cancel");
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(loginOkResponse())
      .mockResolvedValueOnce(boardErrorResponse)
      .mockResolvedValueOnce(logoutOkResponse());
    global.fetch = fetchMock;

    await expect(createScrumBoardItem(params)).rejects.toThrow(
      /^スクラムかんばんの列を取得できません \(status=500\)$/,
    );
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toEqual(
      new URL("https://board.example.test/api/auth/logout"),
    );
  });

  it.each([
    ["columns が null", () => Response.json({ columns: null })],
    ["本文が JSON でない", () => new Response("not json", { status: 200 })],
    ["列が null だけ", () => Response.json({ columns: [null] })],
    [
      "受付の列の id が 0",
      () => Response.json({ columns: [{ name: "受付", id: 0 }] }),
    ],
    [
      "受付の列の id が -1",
      () => Response.json({ columns: [{ name: "受付", id: -1 }] }),
    ],
    [
      "受付の列の id が 1.5",
      () => Response.json({ columns: [{ name: "受付", id: 1.5 }] }),
    ],
    [
      "受付の列の id が文字列",
      () => Response.json({ columns: [{ name: "受付", id: "1" }] }),
    ],
    [
      "受付の列の id が安全な範囲の外",
      () =>
        Response.json({
          columns: [{ name: "受付", id: Number.MAX_SAFE_INTEGER + 1 }],
        }),
    ],
  ])(
    "列の応答が壊れていれば（%s）起票せず、ログアウトする",
    async (_, boardResponse) => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(loginOkResponse())
        .mockResolvedValueOnce(boardResponse())
        .mockResolvedValueOnce(logoutOkResponse());
      global.fetch = fetchMock;

      await expect(createScrumBoardItem(params)).rejects.toThrow(
        /^スクラムかんばんに有効な受付の列がありません$/,
      );
      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(fetchMock.mock.calls[2][0]).toEqual(
        new URL("https://board.example.test/api/auth/logout"),
      );
    },
  );
});
