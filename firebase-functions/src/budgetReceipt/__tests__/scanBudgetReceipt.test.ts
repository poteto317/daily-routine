/** @jest-environment node */
import { createHash } from "node:crypto";
import * as logger from "firebase-functions/logger";
import type { Firestore } from "../../adminSdk";
import { createFakeFirestore } from "../../agentApi/__tests__/fakeFirestore";
import { scanBudgetReceipt } from "../scanBudgetReceipt";

jest.mock("firebase-functions/v2/https", () => ({
  HttpsError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
  onCall: (options: unknown, handler: unknown) => ({ options, handler }),
}));
jest.mock("firebase-functions/logger", () => ({ warn: jest.fn() }));
const mockSecret = jest.fn();
jest.mock("firebase-functions/params", () => ({
  defineSecret: (name: string) => ({ name, value: () => mockSecret() }),
}));
const mockRead = jest.fn();
const mockSender = jest.fn();
jest.mock(
  "../readReceipt.js",
  () => ({ readReceipt: mockRead, createReceiptSender: mockSender }),
  { virtual: true },
);

const auth = {
  uid: "user",
  token: { firebase: { sign_in_provider: "google.com" } },
};
const jpeg = (bytes = 10) => {
  const buffer = Buffer.alloc(bytes);
  buffer.set([255, 216, 255]);
  return buffer.toString("base64");
};
const data = { image: jpeg(), categories: ["食費"] };
const path =
  "budgetReceiptUsage/" + createHash("sha256").update(auth.uid).digest("hex");
const setup = () => {
  const fake = createFakeFirestore({});
  const fn = scanBudgetReceipt(fake.db as unknown as Firestore) as unknown as {
    options: unknown;
    handler: (request: unknown) => Promise<unknown>;
  };
  return { fake, ...fn };
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSecret.mockReturnValue("  key\n");
  mockRead.mockResolvedValue(null);
});

it("App Check と専用 Secret を指定し、設定を整えてから1回だけ解析する", async () => {
  const { options, handler, fake } = setup();
  expect(options).toMatchObject({
    enforceAppCheck: true,
    region: "asia-northeast1",
    secrets: [{ name: "BUDGET_RECEIPT_API_KEY" }],
  });
  const fields = { date: "2026-06-01", amount: 320, categoryIndex: 1 };
  mockRead.mockResolvedValue(fields);
  await expect(handler({ auth, data })).resolves.toEqual(fields);
  expect(mockRead).toHaveBeenCalledTimes(1);
  expect(mockRead).toHaveBeenCalledWith(data, mockSender.mock.results[0].value);
  expect(mockSender).toHaveBeenCalledWith("key");
  expect(fake.get(path)).toEqual({ date: expect.any(String), count: 1 });
});

it.each([
  [undefined, "unauthenticated"],
  [{ uid: "a" }, "permission-denied"],
  [
    { uid: "a", token: { firebase: { sign_in_provider: "anonymous" } } },
    "permission-denied",
  ],
])("未認証・匿名・認証方式不明は拒否 %#", async (user, code) => {
  const { handler, fake } = setup();
  await expect(handler({ auth: user, data })).rejects.toMatchObject({ code });
  expect(fake.writes).toHaveLength(0);
  expect(mockRead).not.toHaveBeenCalled();
});

it.each([
  { image: "QQ==" },
  { image: jpeg() + "!" },
  { image: jpeg(2 * 1024 * 1024 + 1) },
  { categories: Array(101).fill("食費") },
  { categories: ["a".repeat(101)] },
  { categories: [{ id: "1", name: "食費" }] },
  { categories: [" "] },
  { uid: "extra" },
])("不正な写真やカテゴリでは枠を消費しない %#", async (invalid) => {
  const { handler, fake } = setup();
  await expect(
    handler({ auth, data: { ...data, ...invalid } }),
  ).rejects.toMatchObject({ code: "invalid-argument" });
  expect(fake.writes).toHaveLength(0);
  expect(mockRead).not.toHaveBeenCalled();
});

it("画像と名称の上限までは許可する", async () => {
  const { handler } = setup();
  await expect(
    handler({
      auth,
      data: {
        image: jpeg(2 * 1024 * 1024),
        categories: Array(100).fill("あ".repeat(100)),
      },
    }),
  ).resolves.toBeNull();
});

it.each(["   ", " None "])("キー無効時には枠を消費しない %#", async (key) => {
  mockSecret.mockReturnValue(key);
  const { handler, fake } = setup();
  await expect(handler({ auth, data })).rejects.toMatchObject({
    code: "failed-precondition",
  });
  expect(fake.writes).toHaveLength(0);
  expect(mockRead).not.toHaveBeenCalled();
});

it("未分類でも1日20回まで。運動記録の回数とは分ける", async () => {
  const { handler, fake } = setup();
  for (let i = 0; i < 20; i++)
    await handler({ auth, data: { ...data, categories: [] } });
  await expect(handler({ auth, data })).rejects.toMatchObject({
    code: "resource-exhausted",
  });
  expect(mockRead).toHaveBeenCalledTimes(20);
  expect(fake.get(path)).toMatchObject({ count: 20 });
});

it("解析失敗でも消費し、本文・キー・カテゴリを応答やログに出さない", async () => {
  const { handler, fake } = setup();
  mockRead.mockRejectedValue(new Error("key 食費 " + data.image));
  await expect(handler({ auth, data })).rejects.toMatchObject({
    code: "internal",
    message: "Receipt scan failed",
  });
  expect(fake.get(path)).toMatchObject({ count: 1 });
  expect(logger.warn).toHaveBeenCalledWith("レシートの読み取りに失敗しました");
});
