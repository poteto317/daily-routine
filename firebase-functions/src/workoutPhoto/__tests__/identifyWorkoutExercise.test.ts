/** @jest-environment node */
// onCall は、渡された設定と処理本体を { options, handler } としてそのまま返すモックにする
jest.mock("firebase-functions/v2/https", () => ({
  HttpsError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
  onCall: jest.fn((options: unknown, handler: unknown) => ({
    options,
    handler,
  })),
}));
jest.mock("firebase-functions/logger", () => ({ warn: jest.fn() }));

const mockIdentify = jest.fn();
const mockCreateSender = jest.fn((apiKey: string) => ({ apiKey }));
const mockLoadIdentifier = jest.fn(() => ({
  identifyWithClaude: mockIdentify,
  createClaudeIdentifySender: mockCreateSender,
}));
// 静的 import への退行と NodeNext の出力先の両方を監視する
jest.mock("../identifyWithClaude", () => mockLoadIdentifier());
jest.mock("../identifyWithClaude.js", () => mockLoadIdentifier(), {
  virtual: true,
});

import * as logger from "firebase-functions/logger";
import type { Firestore } from "../../adminSdk";
import { createFakeFirestore } from "../../agentApi/__tests__/fakeFirestore";
import { anthropicApiKey } from "../../claude/anthropicApiKey";
import { IdentifyError } from "../identifyError";
import {
  handleIdentify,
  identifyWorkoutExercise,
} from "../identifyWorkoutExercise";

const API_KEY = "sk-ant-secret-key";
const IMAGE = Buffer.from([0xff, 0xd8, 0xff, 0x00]).toString("base64");
const data = { image: IMAGE, exercises: [{ id: "e1", name: "秘密の種目" }] };
const auth = { uid: "u1", token: { firebase: { sign_in_provider: "google" } } };

const setup = (apiKey = API_KEY) => {
  const deps = {
    apiKey,
    consumeQuota: jest.fn().mockResolvedValue(undefined),
    logger: { warn: jest.fn() },
  };
  return deps;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockIdentify.mockResolvedValue(["e1"]);
});

// SDK の読み込みを確かめるため、最初に実行する
it("拒否する呼び出しでは Claude のモジュールを読み込まない", async () => {
  await expect(handleIdentify({ data }, setup())).rejects.toMatchObject({
    code: "unauthenticated",
  });
  expect(mockLoadIdentifier).not.toHaveBeenCalled();
});

describe("handleIdentify", () => {
  it.each([
    ["未ログイン", { data }, API_KEY, "unauthenticated"],
    [
      "匿名",
      {
        auth: {
          uid: "u1",
          token: { firebase: { sign_in_provider: "anonymous" } },
        },
        data,
      },
      API_KEY,
      "permission-denied",
    ],
    ["不正な入力", { auth, data: {} }, API_KEY, "invalid-argument"],
    ["キーが none", { auth, data }, " none\n", "failed-precondition"],
    ["キーが空", { auth, data }, "  ", "failed-precondition"],
  ])(
    "%sは回数を消費せず Claude を呼ばずに拒否する",
    async (_, request, apiKey, code) => {
      const deps = setup(apiKey);
      await expect(handleIdentify(request, deps)).rejects.toMatchObject({
        code,
      });
      expect(deps.consumeQuota).not.toHaveBeenCalled();
      expect(mockIdentify).not.toHaveBeenCalled();
    },
  );

  it("上限に達していれば Claude を呼ばない", async () => {
    const deps = setup();
    deps.consumeQuota.mockRejectedValue({ code: "resource-exhausted" });
    await expect(handleIdentify({ auth, data }, deps)).rejects.toMatchObject({
      code: "resource-exhausted",
    });
    expect(mockIdentify).not.toHaveBeenCalled();
  });

  it("回数を消費してから、trim したキーで判定して id を返す", async () => {
    const deps = setup(`${API_KEY}\n`);
    await expect(handleIdentify({ auth, data }, deps)).resolves.toEqual({
      exerciseIds: ["e1"],
    });
    expect(deps.consumeQuota).toHaveBeenCalledWith("u1");
    expect(mockCreateSender).toHaveBeenCalledWith(API_KEY);
    expect(mockIdentify).toHaveBeenCalledWith(data, { apiKey: API_KEY });
    expect(deps.consumeQuota.mock.invocationCallOrder[0]).toBeLessThan(
      mockIdentify.mock.invocationCallOrder[0],
    );
  });

  it.each([
    [new IdentifyError("timeout"), "timeout"],
    [new Error(`${API_KEY} ${IMAGE} 秘密の種目`), "unknown"],
  ])(
    "判定の失敗は internal にし、分類だけをログに出す（%#）",
    async (error, reason) => {
      mockIdentify.mockRejectedValue(error);
      const deps = setup();
      const thrown = await handleIdentify({ auth, data }, deps).catch((e) => e);

      expect(thrown.code).toBe("internal");
      expect(thrown.message).not.toContain(API_KEY);
      expect(deps.logger.warn.mock.calls).toEqual([
        [`写真の判定に失敗しました (${reason})`],
      ]);
    },
  );
});

type Captured = {
  options: Record<string, unknown>;
  handler: (request: unknown) => Promise<unknown>;
};

describe("identifyWorkoutExercise", () => {
  const register = (docs: Record<string, Record<string, unknown>> = {}) => {
    const fake = createFakeFirestore(docs);
    const fn = identifyWorkoutExercise(
      fake.db as unknown as Firestore,
    ) as unknown as Captured;
    return { fake, fn };
  };

  it("App Check を強制し、リージョン・上限時間・メモリ・シークレットを指定する", () => {
    expect(register().fn.options).toEqual({
      region: "asia-northeast1",
      enforceAppCheck: true,
      timeoutSeconds: 60,
      memory: "512MiB",
      secrets: [anthropicApiKey],
    });
  });

  it("Claude が失敗しても、消費した回数は戻さない", async () => {
    jest.spyOn(anthropicApiKey, "value").mockReturnValue(API_KEY);
    mockIdentify.mockRejectedValue(new IdentifyError("timeout"));
    const { fake, fn } = register();

    await expect(fn.handler({ auth, data })).rejects.toMatchObject({
      code: "internal",
    });

    // 利用者ごとの回数と、全利用者の合計の 2 件を書く
    expect(fake.writes).toHaveLength(2);
    for (const write of fake.writes) {
      expect(fake.get(write.path)).toMatchObject({ count: 1 });
    }
    expect(logger.warn).toHaveBeenCalledWith(
      "写真の判定に失敗しました (timeout)",
    );
  });
});
