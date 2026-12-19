import type { Firestore } from "../../adminSdk";
/** @jest-environment node */
import * as logger from "firebase-functions/logger";
import { hashApiKey } from "../apiKey";
import { resolveApiKey } from "../apiKeyLookup";

jest.mock("firebase-functions/logger", () => ({ error: jest.fn() }));

jest.mock("../accountStatus", () => ({ isAccountActive: async () => true }));

const VALID_KEY = `drk_${"A".repeat(43)}`;
const NOW = 1_700_000_000_000;
const futureExpires = { toMillis: () => NOW + 60_000 };
const pastExpires = { toMillis: () => NOW - 1 };

const fakeDb = (docs: Record<string, Record<string, unknown>>) => {
  const update = jest.fn(async () => undefined);
  const get = jest.fn(async (id: string) => ({
    exists: id in docs,
    data: () => docs[id],
  }));
  const collection = jest.fn((name: string) => ({
    doc: (id: string) => ({ get: () => get(id), update }),
    name,
  }));
  return {
    db: { collection } as unknown as Firestore,
    get,
    collection,
    update,
  };
};

const validDoc = (overrides: Record<string, unknown> = {}) => ({
  uid: "user-1",
  expiresAt: futureExpires,
  ...overrides,
});

describe("resolveApiKey", () => {
  it("有効な expiresAt なら uid を返し lastUsedAt を更新する", async () => {
    const { db, get, collection, update } = fakeDb({
      [hashApiKey(VALID_KEY)]: validDoc(),
    });
    const serverTimestamp = jest.fn(() => "SERVER_TS");
    await expect(
      resolveApiKey(db, VALID_KEY, { nowMs: NOW, serverTimestamp }),
    ).resolves.toEqual({
      uid: "user-1",
      readOnly: false,
      keyHash: hashApiKey(VALID_KEY),
    });
    expect(collection).toHaveBeenCalledWith("apiKeys");
    expect(get).toHaveBeenCalledWith(hashApiKey(VALID_KEY));
    expect(update).toHaveBeenCalledWith({ lastUsedAt: "SERVER_TS" });
    expect(serverTimestamp).toHaveBeenCalled();
  });

  it("createdAt が古くても保存済み expiresAt が未来なら通す（TTL 再計算しない）", async () => {
    const { db, update } = fakeDb({
      [hashApiKey(VALID_KEY)]: validDoc({
        createdAt: { toMillis: () => NOW - 200 * 24 * 60 * 60 * 1000 },
      }),
    });
    await expect(resolveApiKey(db, VALID_KEY, { nowMs: NOW })).resolves.toEqual(
      { uid: "user-1", readOnly: false, keyHash: hashApiKey(VALID_KEY) },
    );
    expect(update).toHaveBeenCalled();
  });

  it.each(["read", "write", null, 1])(
    "scope が %p のキーは読み取り専用にする",
    async (scope) => {
      const { db } = fakeDb({ [hashApiKey(VALID_KEY)]: validDoc({ scope }) });
      await expect(
        resolveApiKey(db, VALID_KEY, { nowMs: NOW }),
      ).resolves.toEqual({
        uid: "user-1",
        readOnly: true,
        keyHash: hashApiKey(VALID_KEY),
      });
    },
  );

  it("形式不正のキーは Firestore を引かずに null", async () => {
    const { db, collection, update } = fakeDb({});
    await expect(resolveApiKey(db, "bad")).resolves.toBeNull();
    expect(collection).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("未登録（失効＝ドキュメント削除を含む）は null", async () => {
    const { db, update } = fakeDb({});
    await expect(
      resolveApiKey(db, VALID_KEY, { nowMs: NOW }),
    ).resolves.toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it.each([{ uid: 1 }, { uid: "" }, { uid: null }, {}])(
    "uid が空でない文字列でないドキュメント %j は null で update しない",
    async (doc) => {
      const { db, update } = fakeDb({
        [hashApiKey(VALID_KEY)]: { ...doc, expiresAt: futureExpires },
      });
      await expect(
        resolveApiKey(db, VALID_KEY, { nowMs: NOW }),
      ).resolves.toBeNull();
      expect(update).not.toHaveBeenCalled();
    },
  );

  it("expiresAt 欠落は null で update しない", async () => {
    const { db, update } = fakeDb({
      [hashApiKey(VALID_KEY)]: { uid: "user-1" },
    });
    await expect(
      resolveApiKey(db, VALID_KEY, { nowMs: NOW }),
    ).resolves.toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it("expiresAt が Timestamp でなければ null で update しない", async () => {
    const { db, update } = fakeDb({
      [hashApiKey(VALID_KEY)]: { uid: "user-1", expiresAt: NOW + 1 },
    });
    await expect(
      resolveApiKey(db, VALID_KEY, { nowMs: NOW }),
    ).resolves.toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it("now >= expiresAt なら null（境界含む）で update しない", async () => {
    const { db, update } = fakeDb({
      [hashApiKey(VALID_KEY)]: {
        uid: "user-1",
        expiresAt: { toMillis: () => NOW },
      },
    });
    await expect(
      resolveApiKey(db, VALID_KEY, { nowMs: NOW }),
    ).resolves.toBeNull();
    expect(update).not.toHaveBeenCalled();

    const expired = fakeDb({
      [hashApiKey(VALID_KEY)]: { uid: "user-1", expiresAt: pastExpires },
    });
    await expect(
      resolveApiKey(expired.db, VALID_KEY, { nowMs: NOW }),
    ).resolves.toBeNull();
    expect(expired.update).not.toHaveBeenCalled();
  });

  it("lastUsedAt update が失敗しても uid を返し、平文キーをログに出さない", async () => {
    const { db, update } = fakeDb({
      [hashApiKey(VALID_KEY)]: validDoc(),
    });
    update.mockRejectedValue(new Error("unavailable"));
    const onError = jest.fn();
    await expect(
      resolveApiKey(db, VALID_KEY, {
        nowMs: NOW,
        onLastUsedUpdateError: onError,
      }),
    ).resolves.toEqual({
      uid: "user-1",
      readOnly: false,
      keyHash: hashApiKey(VALID_KEY),
    });
    expect(onError).toHaveBeenCalledTimes(1);
    const [err, keyHash] = onError.mock.calls[0];
    expect(err).toEqual(new Error("unavailable"));
    expect(keyHash).toBe(hashApiKey(VALID_KEY));
    expect(JSON.stringify(onError.mock.calls)).not.toContain(VALID_KEY);
  });

  it("未注入の logger.error でも平文キーを出さない", async () => {
    const { db, update } = fakeDb({
      [hashApiKey(VALID_KEY)]: validDoc(),
    });
    update.mockRejectedValue(new Error("unavailable"));
    (logger.error as jest.Mock).mockClear();
    await expect(resolveApiKey(db, VALID_KEY, { nowMs: NOW })).resolves.toEqual(
      { uid: "user-1", readOnly: false, keyHash: hashApiKey(VALID_KEY) },
    );
    expect(logger.error).toHaveBeenCalled();
    expect(
      JSON.stringify((logger.error as jest.Mock).mock.calls),
    ).not.toContain(VALID_KEY);
  });

  it("ドキュメントは存在するが data() が undefined なら null", async () => {
    const update = jest.fn();
    const collection = jest.fn(() => ({
      doc: () => ({
        get: async () => ({ exists: true, data: () => undefined }),
        update,
      }),
    }));
    const db = { collection } as unknown as Firestore;
    await expect(
      resolveApiKey(db, VALID_KEY, { nowMs: NOW }),
    ).resolves.toBeNull();
    expect(update).not.toHaveBeenCalled();
  });
});
