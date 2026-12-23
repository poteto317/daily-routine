import type { Firestore } from "../../adminSdk";
/** @jest-environment node */
import { hashApiKey } from "../apiKey";
import { resolveApiKey } from "../apiKeyLookup";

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
  it("有効な expiresAt なら uid を返し、何も書かない", async () => {
    const { db, get, collection, update } = fakeDb({
      [hashApiKey(VALID_KEY)]: validDoc(),
    });
    await expect(resolveApiKey(db, VALID_KEY, { nowMs: NOW })).resolves.toEqual(
      {
        uid: "user-1",
        readOnly: false,
        keyHash: hashApiKey(VALID_KEY),
      },
    );
    expect(collection).toHaveBeenCalledWith("apiKeys");
    expect(get).toHaveBeenCalledWith(hashApiKey(VALID_KEY));
    expect(update).not.toHaveBeenCalled();
  });

  it("createdAt が古くても保存済み expiresAt が未来なら通す（TTL 再計算しない）", async () => {
    const { db } = fakeDb({
      [hashApiKey(VALID_KEY)]: validDoc({
        createdAt: { toMillis: () => NOW - 200 * 24 * 60 * 60 * 1000 },
      }),
    });
    await expect(resolveApiKey(db, VALID_KEY, { nowMs: NOW })).resolves.toEqual(
      { uid: "user-1", readOnly: false, keyHash: hashApiKey(VALID_KEY) },
    );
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
