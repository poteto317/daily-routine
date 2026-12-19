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

const key = `drk_${"A".repeat(43)}`;
const keyPath = `apiKeys/${hashApiKey(key)}`;
const category = { id: "food", name: "食費" };

const requestCategories = async (expiresAt: number) => {
  const fake = createFakeFirestore({
    [keyPath]: {
      uid: "u1",
      scope: "read",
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
      method: "GET",
      path: "/budget/categories",
      query: {},
    } as unknown as Request,
    res as unknown as Response,
  );
  return { options, res, keyData: fake.get(keyPath) };
};

describe("agentApi の HTTP 登録", () => {
  beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(5000);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("東京リージョンのハンドラは期限直前のキーで一覧を返し、利用時刻を記録する", async () => {
    const { options, res, keyData } = await requestCategories(5001);
    expect(options.region).toBe("asia-northeast1");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ categories: [category] });
    expect(keyData?.lastUsedAt).toBe("SERVER_TS");
  });

  it("期限に達したキーは拒否し、利用時刻を記録しない", async () => {
    const { res, keyData } = await requestCategories(5000);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(keyData).not.toHaveProperty("lastUsedAt");
  });
});
