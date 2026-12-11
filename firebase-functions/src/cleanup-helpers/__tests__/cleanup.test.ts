import type { Firestore } from "../../adminSdk";
/** @jest-environment node */
import { getCleanupThresholdDate } from "../date";
import { deleteOldNotifications } from "../executor";

describe("getCleanupThresholdDate", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("現在時刻のちょうど 1 日前を返す", () => {
    jest.useFakeTimers({ now: new Date("2026-10-30T00:00:00+09:00") });

    expect(getCleanupThresholdDate()).toEqual(
      new Date("2026-10-29T00:00:00+09:00"),
    );
  });

  it("月初なら前月末日になる", () => {
    jest.useFakeTimers({ now: new Date("2026-03-01T00:00:00+09:00") });

    expect(getCleanupThresholdDate()).toEqual(
      new Date("2026-02-28T00:00:00+09:00"),
    );
  });
});

describe("deleteOldNotifications", () => {
  type BatchMock = {
    delete: jest.Mock;
    commit: jest.Mock;
  };

  const makeDb = (refs: string[], options?: { rejectOnBatchIndex?: number }) => {
    const where = jest.fn(() => ({
      get: jest.fn().mockResolvedValue({
        docs: refs.map((ref) => ({ ref })),
        size: refs.length,
      }),
    }));
    const collection = jest.fn(() => ({ where }));
    const batches: BatchMock[] = [];
    const db = {
      collection,
      batch: () => {
        const batch: BatchMock = {
          delete: jest.fn(),
          commit: jest.fn().mockResolvedValue(undefined),
        };
        if (options?.rejectOnBatchIndex === batches.length) {
          batch.commit.mockRejectedValue(new Error("commit failed"));
        }
        batches.push(batch);
        return batch;
      },
    } as unknown as Firestore;
    return {
      db,
      collection,
      where,
      batches,
    };
  };

  const THRESHOLD = new Date("2026-10-29T00:00:00+09:00");

  it("閾値より古い送信履歴をまとめて削除し、件数を返す", async () => {
    const { db, collection, where, batches } = makeDb(["ref-1", "ref-2"]);

    const deleted = await deleteOldNotifications(db, THRESHOLD);

    expect(deleted).toBe(2);
    expect(collection).toHaveBeenCalledWith("notifications_sent");
    expect(where).toHaveBeenCalledWith("sentAt", "<", THRESHOLD);
    expect(batches).toHaveLength(1);
    expect(batches[0].delete.mock.calls).toEqual([["ref-1"], ["ref-2"]]);
    expect(batches[0].commit).toHaveBeenCalledTimes(1);
  });

  it("対象が無ければ 0 を返す", async () => {
    const { db, batches } = makeDb([]);

    await expect(deleteOldNotifications(db, THRESHOLD)).resolves.toBe(0);
    expect(batches).toHaveLength(0);
  });

  it("コミットに失敗したらエラーをそのまま投げる", async () => {
    const { db } = makeDb(["ref-1"], { rejectOnBatchIndex: 0 });

    await expect(deleteOldNotifications(db, THRESHOLD)).rejects.toThrow(
      "commit failed",
    );
  });

  const expectDeletesBeforeCommit = (batch: BatchMock) => {
    const lastDeleteOrder =
      batch.delete.mock.invocationCallOrder[
        batch.delete.mock.invocationCallOrder.length - 1
      ];
    const commitOrder = batch.commit.mock.invocationCallOrder[0];
    expect(lastDeleteOrder).toBeLessThan(commitOrder);
  };

  it("ちょうど 500 件なら 1 バッチで削除する", async () => {
    const refs = Array.from({ length: 500 }, (_, i) => `ref-${i}`);
    const { db, batches } = makeDb(refs);

    await expect(deleteOldNotifications(db, THRESHOLD)).resolves.toBe(500);

    expect(batches).toHaveLength(1);
    expect(batches[0].delete).toHaveBeenCalledTimes(500);
    expect(batches[0].commit).toHaveBeenCalledTimes(1);
    expectDeletesBeforeCommit(batches[0]);
  });

  it("501 件なら 500 と 1 の 2 バッチで削除する", async () => {
    const refs = Array.from({ length: 501 }, (_, i) => `ref-${i}`);
    const { db, batches } = makeDb(refs);

    await expect(deleteOldNotifications(db, THRESHOLD)).resolves.toBe(501);

    expect(batches).toHaveLength(2);
    expect(batches[0].delete).toHaveBeenCalledTimes(500);
    expect(batches[1].delete).toHaveBeenCalledTimes(1);
    expect(batches[0].commit).toHaveBeenCalledTimes(1);
    expect(batches[1].commit).toHaveBeenCalledTimes(1);
    const deletedRefs = batches.flatMap((b) =>
      b.delete.mock.calls.map((c: [string]) => c[0]),
    );
    expect(deletedRefs).toEqual(refs);
    batches.forEach(expectDeletesBeforeCommit);
  });

  it("1001 件なら 500・500・1 の 3 バッチで削除する", async () => {
    const refs = Array.from({ length: 1001 }, (_, i) => `ref-${i}`);
    const { db, batches } = makeDb(refs);

    await expect(deleteOldNotifications(db, THRESHOLD)).resolves.toBe(1001);

    expect(batches).toHaveLength(3);
    expect(batches.map((b) => b.delete.mock.calls.length)).toEqual([
      500, 500, 1,
    ]);
    const deletedRefs = batches.flatMap((b) =>
      b.delete.mock.calls.map((c: [string]) => c[0]),
    );
    expect(deletedRefs).toEqual(refs);
    batches.forEach(expectDeletesBeforeCommit);
  });

  it("2 チャンク目の commit が失敗したら例外を投げ、後続チャンクは作らない", async () => {
    const refs = Array.from({ length: 1001 }, (_, i) => `ref-${i}`);
    const { db, batches } = makeDb(refs, { rejectOnBatchIndex: 1 });

    await expect(deleteOldNotifications(db, THRESHOLD)).rejects.toThrow(
      "commit failed",
    );
    expect(batches).toHaveLength(2);
    expect(batches[0].commit).toHaveBeenCalledTimes(1);
    expect(batches[1].commit).toHaveBeenCalledTimes(1);
  });
});
