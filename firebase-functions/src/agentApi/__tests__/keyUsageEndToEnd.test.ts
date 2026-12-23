/** @jest-environment node */
import * as logger from "firebase-functions/logger";
import type { Request } from "firebase-functions/https";
import type { Response } from "express";
import { hashApiKey } from "../apiKey";
import { createFirestoreHandlerDeps } from "../firestoreDeps";
import { createAgentApiHandler } from "../handler";
import { createFakeFirestore, type FakeOperation } from "./fakeFirestore";

jest.mock("firebase-functions/logger", () => ({ error: jest.fn() }));

jest.mock("../accountStatus", () => ({ isAccountActive: async () => true }));

const KEY = `drk_${"A".repeat(43)}`;
const KEY_PATH = `apiKeys/${hashApiKey(KEY)}`;
const NOW = 5000;
const CATEGORIES = { budgetCategories: [{ id: "c1", name: "食費" }] };
const FULL_WINDOW = { writeWindowStart: NOW, writeWindowCount: 60 };

type RequestCase = {
  method?: string;
  path?: string;
  query?: Record<string, unknown>;
  body?: unknown;
};

type SetUpOptions = {
  key?: Record<string, unknown>;
  user?: Record<string, unknown> | null;
  before?: (operation: FakeOperation) => Promise<void> | void;
};

const setUp = ({ key, user = CATEGORIES, before }: SetUpOptions = {}) => {
  const fake = createFakeFirestore(
    {
      [KEY_PATH]: { uid: "u1", expiresAt: { toMillis: () => 9000 }, ...key },
      ...(user ? { "users/u1": { lastModified: 1000, ...user } } : {}),
    },
    { before },
  );
  const handler = createAgentApiHandler(
    createFirestoreHandlerDeps(fake.db, {
      now: () => NOW,
      serverTimestamp: () => "SERVER_TS",
    }),
  );
  const res = { set: jest.fn(), status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  const send = ({
    method = "GET",
    path = "/budget/categories",
    query = {},
    body = {},
  }: RequestCase = {}) =>
    handler(
      {
        method,
        path,
        headers: { authorization: `Bearer ${KEY}` },
        query,
        body,
      } as unknown as Request,
      res as unknown as Response,
    );
  return { fake, res, send };
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

/** 指定した種類の操作だけを、release を呼ぶまで止める。始まった操作は started に残す。 */
const holdOperation = (held: FakeOperation["kind"]) => {
  const started: FakeOperation["kind"][] = [];
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const before = ({ kind }: FakeOperation) => {
    started.push(kind);
    return kind === held ? gate : undefined;
  };
  return { started, release, before };
};

const EXPENSES = "/budget/expenses";
const DUPLICATED_QUERY = { month: ["2026-10", "2026-11"] };

const FAILURES: [string, number, RequestCase, SetUpOptions][] = [
  ["知らないクエリ", 400, { path: EXPENSES, query: { mont: "x" } }, {}],
  ["重なったクエリ", 400, { path: EXPENSES, query: DUPLICATED_QUERY }, {}],
  [
    "不正な ID",
    400,
    { method: "PATCH", path: "/budget/categories/%E0%A4%A" },
    {},
  ],
  ["読み取り専用のキー", 403, { method: "POST" }, { key: { scope: "read" } }],
  ["無い経路", 404, { path: "/nope" }, {}],
  ["同期データなし", 404, {}, { user: null }],
  ["メソッド違い", 405, { method: "PUT" }, {}],
  ["回数の上限", 429, { method: "POST" }, { key: FULL_WINDOW }],
];

describe("キーの利用時刻の更新", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ["update", "getAll"],
    ["getAll", "update"],
  ] as const)(
    "一覧で %s を止めても %s が始まり、両方が終わるまで応答しない",
    async (held, other) => {
      const { started, release, before } = holdOperation(held);
      const { fake, res, send } = setUp({ before });
      const request = send();
      await flush();
      expect(started).toEqual(expect.arrayContaining(["get", held, other]));
      expect(res.status).not.toHaveBeenCalled();

      release();
      await request;
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        categories: [{ id: "c1", name: "食費" }],
      });
      expect(fake.get(KEY_PATH)).toMatchObject({ lastUsedAt: "SERVER_TS" });
    },
  );

  it.each(FAILURES)(
    "%s（%i）でも、更新し終えてから応答する",
    async (_name, status, request, options) => {
      const { release, before } = holdOperation("update");
      const { fake, res, send } = setUp({ ...options, before });
      const sent = send(request);
      await flush();
      expect(res.status).not.toHaveBeenCalled();

      release();
      await sent;
      expect(res.status).toHaveBeenCalledWith(status);
      expect(fake.get(KEY_PATH)).toMatchObject({
        ...options.key,
        lastUsedAt: "SERVER_TS",
      });
    },
  );

  it("データの読み取りが失敗しても、更新し終えてから 500 を返す", async () => {
    const { release, before } = holdOperation("update");
    const { fake, res, send } = setUp({
      before: (operation) => {
        if (operation.kind === "getAll") throw new Error("unavailable");
        return before(operation);
      },
    });
    const sent = send();
    await flush();
    expect(res.status).not.toHaveBeenCalled();

    release();
    await sent;
    expect(res.status).toHaveBeenCalledWith(500);
    expect(fake.get(KEY_PATH)).toMatchObject({ lastUsedAt: "SERVER_TS" });
  });

  it.each([
    ["POST", "/budget/categories", { name: "交通費" }, 201],
    ["PATCH", "/budget/categories/c1", { name: "外食" }, 200],
    ["DELETE", "/budget/categories/c1", {}, 200],
    ["POST", "/budget/categories", { name: "" }, 400],
  ])(
    "%s %s %j（%i）は、キーの文書を 1 回だけ更新する",
    async (method, path, body, status) => {
      const { fake, res, send } = setUp();
      await send({ method, path, body });
      expect(res.status).toHaveBeenCalledWith(status);
      expect(
        fake.writes.filter((write) => write.path === KEY_PATH),
      ).toHaveLength(1);
      expect(fake.get(KEY_PATH)).toMatchObject({
        lastUsedAt: "SERVER_TS",
        writeWindowStart: NOW,
        writeWindowCount: 1,
      });
    },
  );

  it("回数を数えるトランザクションが失敗したら、利用時刻だけを更新して 500 を返す", async () => {
    const { fake, res, send } = setUp({
      before: ({ kind }) => {
        if (kind === "commit") throw new Error("contention");
      },
    });
    await send({ method: "POST", body: { name: "交通費" } });
    expect(res.status).toHaveBeenCalledWith(500);
    expect(fake.get(KEY_PATH)).toMatchObject({ lastUsedAt: "SERVER_TS" });
    expect(fake.get(KEY_PATH)).not.toHaveProperty("writeWindowCount");
  });

  it("認証の後に失効したキーは 401 で、更新も作成もしない", async () => {
    const { fake, res, send } = setUp({
      before: ({ kind }) => {
        if (kind === "transactionGet") fake.remove(KEY_PATH);
      },
    });
    await send({ method: "POST", body: { name: "交通費" } });
    expect(res.status).toHaveBeenCalledWith(401);
    expect(fake.get(KEY_PATH)).toBeUndefined();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it.each([
    ["一覧の成功", 200, {}, {}] as (typeof FAILURES)[number],
    ...FAILURES,
  ])(
    "%s（%i）は、更新に失敗しても応答が変わらず、平文のキーを記録しない",
    async (_name, status, request, options) => {
      const succeeded = setUp(options);
      await succeeded.send(request);
      const failed = setUp({
        ...options,
        before: ({ kind }) => {
          if (kind === "update") throw new Error("unavailable");
        },
      });
      await failed.send(request);

      expect(failed.res.status).toHaveBeenCalledWith(status);
      expect(failed.res.json.mock.calls).toEqual(succeeded.res.json.mock.calls);
      expect(failed.res.set.mock.calls).toEqual(succeeded.res.set.mock.calls);
      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(
        JSON.stringify(jest.mocked(logger.error).mock.calls),
      ).not.toContain(KEY);
    },
  );
});
