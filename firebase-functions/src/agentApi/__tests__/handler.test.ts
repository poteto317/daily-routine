/** @jest-environment node */
import type { Request } from "firebase-functions/https";
import type { Response } from "express";
import { ApiError, rateLimited } from "../errors";
import { createAgentApiHandler } from "../handler";
import type { HandlerDeps } from "../handlerDeps";

jest.mock("firebase-functions/logger", () => ({ error: jest.fn() }));

const NOW = new Date("2026-10-03T00:00:00.000Z");
const KEY = `drk_${"A".repeat(43)}`;

const makeRes = () => {
  const res = { set: jest.fn(), status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
};

const makeReq = (
  overrides: Partial<{
    method: string;
    path: string;
    headers: Record<string, string>;
    query: Record<string, unknown>;
    body: unknown;
  }> = {},
): Request =>
  ({
    method: "GET",
    path: "/budget/categories",
    headers: { authorization: `Bearer ${KEY}` },
    query: {},
    body: {},
    ...overrides,
  }) as unknown as Request;

const makeDeps = (overrides: Partial<HandlerDeps> = {}): HandlerDeps => ({
  resolveKey: jest
    .fn()
    .mockResolvedValue({ uid: "u1", readOnly: false, keyHash: "hash-1" }),
  readData: jest.fn().mockResolvedValue({ budgetCategories: [{ id: "c1" }] }),
  runWrite: jest.fn(async (_uid, build) => build({ budgetCategories: [] })),
  recordKeyUse: jest.fn().mockResolvedValue(undefined),
  consumeWriteQuota: jest.fn().mockResolvedValue(undefined),
  now: () => NOW,
  ...overrides,
});

const run = async (deps: HandlerDeps, req: Request) => {
  const res = makeRes();
  await createAgentApiHandler(deps)(req, res as unknown as Response);
  return res;
};

describe("createAgentApiHandler", () => {
  it("Authorization が無ければ 401", async () => {
    const deps = makeDeps();
    const res = await run(deps, makeReq({ headers: {} }));
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: "unauthorized", message: expect.any(String) },
    });
    expect(deps.resolveKey).not.toHaveBeenCalled();
  });

  it("キーが未登録なら 401", async () => {
    const res = await run(
      makeDeps({ resolveKey: jest.fn().mockResolvedValue(null) }),
      makeReq(),
    );
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it("GET は readData の結果を返し、書き込みはしない", async () => {
    const deps = makeDeps();
    const res = await run(deps, makeReq());
    expect(deps.readData).toHaveBeenCalledWith("u1", ["budgetCategories"]);
    expect(deps.runWrite).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ categories: [{ id: "c1" }] });
  });

  it("GET で同期データが無ければ 404 no_sync_data", async () => {
    const res = await run(
      makeDeps({ readData: jest.fn().mockResolvedValue(null) }),
      makeReq(),
    );
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: "no_sync_data", message: expect.any(String) },
    });
  });

  it("POST は runWrite 経由で 201 を返す", async () => {
    const deps = makeDeps();
    const res = await run(
      deps,
      makeReq({ method: "POST", body: { name: "食費" } }),
    );
    expect(deps.runWrite).toHaveBeenCalledWith("u1", expect.any(Function), [
      "budgetCategories",
      "lastModified",
    ]);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({
      category: expect.objectContaining({ name: "食費" }),
    });
  });

  it("重複したクエリパラメータは 400 invalid_query で、操作は実行しない", async () => {
    const deps = makeDeps();
    const res = await run(
      deps,
      makeReq({
        path: "/budget/expenses",
        query: { month: ["2026-10", "2026-11"] },
      }),
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: "invalid_query", message: expect.any(String) },
    });
    expect(deps.readData).not.toHaveBeenCalled();
  });

  it("クエリの打ち間違い（?mont=2026-10）は 400 invalid_query で、全件を返さない", async () => {
    const deps = makeDeps();
    const res = await run(
      deps,
      makeReq({ path: "/budget/expenses", query: { mont: "2026-10" } }),
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: "invalid_query",
        message: expect.stringContaining("mont"),
      },
    });
    expect(deps.readData).not.toHaveBeenCalled();
  });

  it("ルート不一致 404 / メソッド不一致 405 / 検証エラー 400 をエラー形式で返す", async () => {
    const notFoundRes = await run(makeDeps(), makeReq({ path: "/nope" }));
    expect(notFoundRes.status).toHaveBeenCalledWith(404);

    const methodRes = await run(makeDeps(), makeReq({ method: "PUT" }));
    expect(methodRes.status).toHaveBeenCalledWith(405);

    const invalidRes = await run(
      makeDeps(),
      makeReq({ method: "POST", body: { name: "" } }),
    );
    expect(invalidRes.status).toHaveBeenCalledWith(400);
  });

  it("runWrite が ApiError を投げたらその status を返す", async () => {
    const res = await run(
      makeDeps({
        runWrite: jest
          .fn()
          .mockRejectedValue(new ApiError(404, "no_sync_data", "なし")),
      }),
      makeReq({ method: "POST", body: { name: "a" } }),
    );
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it("想定外エラーは 500 で詳細を返さない", async () => {
    const res = await run(
      makeDeps({
        resolveKey: jest.fn().mockRejectedValue(new Error("secret detail")),
      }),
      makeReq(),
    );
    expect(res.status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain("secret detail");
  });
});

describe("読み取り専用キー", () => {
  const readOnlyDeps = () =>
    makeDeps({
      resolveKey: jest
        .fn()
        .mockResolvedValue({ uid: "u1", readOnly: true, keyHash: "hash-1" }),
    });

  it("GET は通る", async () => {
    const res = await run(readOnlyDeps(), makeReq());
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it.each([
    ["POST", "/budget/categories"],
    ["PATCH", "/budget/categories/c1"],
    ["DELETE", "/budget/categories/c1"],
  ])(
    "%s %s は不正な body でも 403 で、読み書きしない",
    async (method, path) => {
      const deps = readOnlyDeps();
      const res = await run(deps, makeReq({ method, path, body: "invalid" }));
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        error: { code: "read_only_key", message: expect.any(String) },
      });
      expect(deps.readData).not.toHaveBeenCalled();
      expect(deps.runWrite).not.toHaveBeenCalled();
      expect(deps.consumeWriteQuota).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["POST", "/nope/x", 404],
    ["PUT", "/budget/categories", 405],
    ["PATCH", "/budget/categories/%E0%A4%A", 400],
  ])("%s %s はルート解決が先で %i", async (method, path, status) => {
    const res = await run(readOnlyDeps(), makeReq({ method, path }));
    expect(res.status).toHaveBeenCalledWith(status);
  });
});

describe("書き込みの回数制限", () => {
  const writeRequests = [
    ["POST", "/budget/categories"],
    ["PATCH", "/budget/categories/c1"],
    ["DELETE", "/budget/categories/c1"],
  ] as const;

  it("list では数えない", async () => {
    const deps = makeDeps();
    await run(deps, makeReq());
    expect(deps.consumeWriteQuota).not.toHaveBeenCalled();
  });

  it.each(writeRequests)(
    "%s %s はキーのハッシュで数えてから runWrite を呼ぶ",
    async (method, path) => {
      const deps = makeDeps();
      await run(deps, makeReq({ method, path, body: { name: "食費" } }));
      expect(deps.consumeWriteQuota).toHaveBeenCalledWith("hash-1");
      expect(deps.consumeWriteQuota).toHaveBeenCalledTimes(1);
      expect(
        jest.mocked(deps.consumeWriteQuota).mock.invocationCallOrder[0],
      ).toBeLessThan(jest.mocked(deps.runWrite).mock.invocationCallOrder[0]);
    },
  );

  it.each(writeRequests)(
    "%s %s は上限超過なら 429 と Retry-After で、runWrite を呼ばない",
    async (method, path) => {
      const deps = makeDeps({
        consumeWriteQuota: jest.fn().mockRejectedValue(rateLimited(42, 60)),
      });
      const res = await run(
        deps,
        makeReq({ method, path, body: { name: "食費" } }),
      );
      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.set).toHaveBeenCalledWith("Retry-After", "42");
      expect(res.json).toHaveBeenCalledWith({
        error: { code: "rate_limited", message: expect.any(String) },
      });
      expect(deps.runWrite).not.toHaveBeenCalled();
    },
  );

  it("数える処理が失敗したら 500 で、runWrite を呼ばない", async () => {
    const deps = makeDeps({
      consumeWriteQuota: jest.fn().mockRejectedValue(new Error("contention")),
    });
    const res = await run(
      deps,
      makeReq({ method: "POST", body: { name: "食費" } }),
    );
    expect(res.status).toHaveBeenCalledWith(500);
    expect(deps.runWrite).not.toHaveBeenCalled();
    expect(deps.recordKeyUse).toHaveBeenCalledTimes(1);
  });

  it("不正な body の POST（400）も数える", async () => {
    const deps = makeDeps();
    const res = await run(
      deps,
      makeReq({ method: "POST", body: { name: "" } }),
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect(deps.consumeWriteQuota).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["POST", "/nope", 404],
    ["PUT", "/budget/categories", 405],
  ])("%s %s（%i）は数えない", async (method, path, status) => {
    const deps = makeDeps();
    const res = await run(deps, makeReq({ method, path }));
    expect(res.status).toHaveBeenCalledWith(status);
    expect(deps.consumeWriteQuota).not.toHaveBeenCalled();
  });
});
