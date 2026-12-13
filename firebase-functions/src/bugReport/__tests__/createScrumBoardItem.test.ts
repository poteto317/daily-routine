/** @jest-environment node */
import { createScrumBoardItem } from "../createScrumBoardItem";

const params = {
  credentials: "reporter:password",
  projectId: 8,
  origin: "https://board.example.test",
  content: { title: "😀".repeat(201), body: "改善提案と添付画像" },
};

describe("createScrumBoardItem", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("対象プロジェクトの受付の列に作成し、公開番号と詳細 URL を返す", async () => {
    const fetchMock = jest
      .fn()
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
      );
    global.fetch = fetchMock;

    await expect(createScrumBoardItem(params)).resolves.toEqual({
      issueNumber: 17,
      issueUrl: "https://board.example.test/items/17?project=8",
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      new URL("https://board.example.test/api/board?projectId=8"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Basic cmVwb3J0ZXI6cGFzc3dvcmQ=",
        }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      new URL("https://board.example.test/api/items"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          projectId: 8,
          columnId: 1,
          title: "😀".repeat(200),
          description: params.content.body,
        }),
      }),
    );
  });

  it("Todo 列と受付の列がある場合は受付の列に作成する", async () => {
    const fetchMock = jest
      .fn()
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
      );
    global.fetch = fetchMock;

    await createScrumBoardItem(params);

    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
      columnId: 5,
    });
  });

  it("Todo 列だけのボードには起票しない", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue(Response.json({ columns: [{ name: "Todo", id: 1 }] }));
    global.fetch = fetchMock;

    await expect(createScrumBoardItem(params)).rejects.toThrow("受付の列");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("受付の列を解決できなければ作成しない", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue(Response.json({ columns: [] }));
    global.fetch = fetchMock;
    await expect(createScrumBoardItem(params)).rejects.toThrow("受付の列");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("作成が拒否されたら応答本文を露出せず再送しない", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        Response.json({ columns: [{ name: "受付", id: 1 }] }),
      )
      .mockResolvedValueOnce(new Response("private response", { status: 403 }));
    global.fetch = fetchMock;
    await expect(createScrumBoardItem(params)).rejects.toThrow(
      /^スクラムかんばんに起票できません \(status=403\)$/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("作成応答が別プロジェクトなら起票成功として記録しない", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        Response.json({ columns: [{ name: "受付", id: 1 }] }),
      )
      .mockResolvedValueOnce(
        Response.json(
          { number: 17, projectId: 9, columnId: 1 },
          { status: 201 },
        ),
      );

    await expect(createScrumBoardItem(params)).rejects.toThrow(
      "起票結果を確認できません",
    );
  });
  it("壊れた作成応答の本文をエラーに含めない", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        Response.json({ columns: [{ name: "受付", id: 1 }] }),
      )
      .mockResolvedValueOnce(new Response("private response", { status: 201 }));

    await expect(createScrumBoardItem(params)).rejects.toThrow(
      /^スクラムかんばんの起票結果を確認できません$/,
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

  it.each(["", "reporter", ":password"])(
    "認証情報 %j では送信しない",
    async (credentials) => {
      const fetchMock = jest.fn();
      global.fetch = fetchMock;

      await expect(
        createScrumBoardItem({ ...params, credentials }),
      ).rejects.toThrow(/^スクラムかんばんの認証情報が未設定または不正です$/);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("列を取得できなければ状態コードだけを伝え、起票しない", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(new Response("private response", { status: 500 }));
    global.fetch = fetchMock;

    await expect(createScrumBoardItem(params)).rejects.toThrow(
      /^スクラムかんばんの列を取得できません \(status=500\)$/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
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
  ])("列の応答が壊れていれば（%s）起票しない", async (_, boardResponse) => {
    const fetchMock = jest.fn().mockResolvedValueOnce(boardResponse());
    global.fetch = fetchMock;

    await expect(createScrumBoardItem(params)).rejects.toThrow(
      /^スクラムかんばんに有効な受付の列がありません$/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
