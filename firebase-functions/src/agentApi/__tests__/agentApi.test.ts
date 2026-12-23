/** @jest-environment node */
import type { Request } from "firebase-functions/https";
import type { Response } from "express";
import { agentApi } from "../agentApi";
import { hashApiKey } from "../apiKey";
import { createFakeFirestore } from "./fakeFirestore";

jest.mock("../../adminSdk", () => ({
  FieldValue: { serverTimestamp: () => "SERVER_TS" },
}));
jest.mock("firebase-functions/https", () => ({
  onRequest: (options: unknown, handler: unknown) => ({ options, handler }),
}));

const mockGetUser = jest.fn();
jest.mock("firebase-admin/auth", () => ({
  getAuth: () => ({ getUser: mockGetUser }),
}));

const key = `drk_${"A".repeat(43)}`;
const keyPath = `apiKeys/${hashApiKey(key)}`;
const category = { id: "food", name: "食費" };

const requestCategories = async (expiresAt: number, method = "GET") => {
  const fake = createFakeFirestore({
    [keyPath]: {
      uid: "u1",
      ...(method === "GET" ? { scope: "read" } : {}),
      expiresAt: { toMillis: () => expiresAt },
    },
    "users/u1": { budgetCategories: [category] },
  });
  const { options, handler } = agentApi(fake.db) as unknown as {
    options: { region: string };
    handler: (req: Request, res: Response) => Promise<void>;
  };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  await handler(
    {
      headers: { authorization: `Bearer ${key}` },
      method,
      body: {},
      path: "/budget/categories",
      query: {},
    } as unknown as Request,
    res as unknown as Response,
  );
  return { options, res, fake, keyData: fake.get(keyPath) };
};

describe("agentApi の HTTP 登録", () => {
  beforeEach(() => {
    mockGetUser.mockReset().mockResolvedValue({ disabled: false });
    jest.spyOn(Date, "now").mockReturnValue(5000);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("東京リージョンのハンドラは期限直前のキーで一覧を返し、利用時刻を記録する", async () => {
    const { options, res, keyData } = await requestCategories(5001);
    expect(mockGetUser).toHaveBeenCalledWith("u1");
    expect(options.region).toBe("asia-northeast1");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ categories: [category] });
    expect(keyData?.lastUsedAt).toBe("SERVER_TS");
  });

  it("期限に達したキーは拒否し、利用時刻を記録しない", async () => {
    const { res, keyData } = await requestCategories(5000);
    expect(mockGetUser).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(keyData).not.toHaveProperty("lastUsedAt");
  });

  it.each(["GET", "POST"])(
    "停止直後の %s は入力検証の前に拒否する",
    async (method) => {
      await requestCategories(5001);
      mockGetUser.mockResolvedValue({ disabled: true });
      const { res, keyData, fake } = await requestCategories(5001, method);
      expect(mockGetUser).toHaveBeenCalledTimes(2);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(keyData).not.toHaveProperty("lastUsedAt");
      expect(keyData).not.toHaveProperty("writeWindowCount");
      expect(fake.reads.map(({ path }) => path)).toEqual([keyPath]);
      expect(fake.writes).toEqual([]);
    },
  );

  it.each([
    ["auth/user-not-found", 401, "unauthorized"],
    ["auth/internal-error", 503, "auth_unavailable"],
  ] as const)(
    "利用者の照会が %s なら詳細を伏せて拒否する",
    async (code, status, publicCode) => {
      mockGetUser.mockRejectedValue({ code, message: "internal detail" });
      const { res, keyData, fake } = await requestCategories(5001);
      expect(res.status).toHaveBeenCalledWith(status);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          code: publicCode,
          message: expect.not.stringContaining("internal detail"),
        },
      });
      expect(keyData).not.toHaveProperty("lastUsedAt");
      expect(fake.reads.map(({ path }) => path)).toEqual([keyPath]);
      expect(fake.writes).toEqual([]);
    },
  );
});
