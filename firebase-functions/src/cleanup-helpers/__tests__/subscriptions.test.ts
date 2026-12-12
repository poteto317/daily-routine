/** @jest-environment node */
import type { Firestore } from "../../adminSdk";
import { getSubscriptionThresholdDate } from "../date";
import { deleteStaleSubscriptions } from "../subscriptions";

afterEach(() => {
  jest.useRealTimers();
});

it("閾値は実行時点の 270 日前", () => {
  jest.useFakeTimers({ now: new Date("2026-12-13T00:00:00+09:00") });
  expect(getSubscriptionThresholdDate()).toEqual(
    new Date("2026-03-18T00:00:00+09:00"),
  );
});

/** pages の順に問い合わせ結果を返す fake */
const makeDb = (pages: number[], failCommitAt?: number) => {
  let page = 0;
  const get = jest.fn(async () => {
    const size = pages[page] ?? 0;
    const current = page;
    page += 1;
    return {
      docs: Array.from({ length: size }, (_, i) => ({
        ref: `ref-${current}-${i}`,
        updateTime: `time-${current}-${i}`,
      })),
    };
  });
  const limit = jest.fn(() => ({ get }));
  const select = jest.fn(() => ({ limit }));
  const where = jest.fn(() => ({ select }));
  const collection = jest.fn(() => ({ where }));
  const remove = jest.fn();
  let commits = 0;
  const commit = jest.fn(async () => {
    if (commits++ === failCommitAt) throw new Error("precondition");
  });
  const batch = jest.fn(() => ({ delete: remove, commit }));
  return {
    db: { collection, batch } as unknown as Firestore,
    collection,
    where,
    select,
    limit,
    get,
    remove,
    commit,
  };
};

const threshold = new Date("2026-03-18T00:00:00+09:00");

it("古い購読を更新時刻の前提条件を付けて削除し、件数を返す", async () => {
  const fake = makeDb([2]);
  await expect(deleteStaleSubscriptions(fake.db, threshold)).resolves.toBe(2);
  expect(fake.collection).toHaveBeenCalledWith("notificationSubscriptions");
  expect(fake.where).toHaveBeenCalledWith("updatedAt", "<", threshold);
  expect(fake.select).toHaveBeenCalledWith();
  expect(fake.limit).toHaveBeenCalledWith(500);
  expect(fake.remove.mock.calls).toEqual([
    ["ref-0-0", { lastUpdateTime: "time-0-0" }],
    ["ref-0-1", { lastUpdateTime: "time-0-1" }],
  ]);
  expect(fake.commit).toHaveBeenCalledTimes(1);
});

it("該当が無ければコミットしない", async () => {
  const fake = makeDb([0]);
  await expect(deleteStaleSubscriptions(fake.db, threshold)).resolves.toBe(0);
  expect(fake.commit).not.toHaveBeenCalled();
});

it("500 件取れた間は繰り返す", async () => {
  const fake = makeDb([500, 500, 3]);
  await expect(deleteStaleSubscriptions(fake.db, threshold)).resolves.toBe(
    1003,
  );
  expect(fake.commit).toHaveBeenCalledTimes(3);
  expect(fake.get).toHaveBeenCalledTimes(3);
});

it("1 回の実行は 20 バッチで打ち切る", async () => {
  const fake = makeDb(Array(25).fill(500));
  await expect(deleteStaleSubscriptions(fake.db, threshold)).resolves.toBe(
    10000,
  );
  expect(fake.commit).toHaveBeenCalledTimes(20);
});

it("コミットが失敗したらそこで打ち切る", async () => {
  const fake = makeDb([500, 500, 500], 1);
  await expect(deleteStaleSubscriptions(fake.db, threshold)).rejects.toThrow(
    "precondition",
  );
  expect(fake.get).toHaveBeenCalledTimes(2);
});
