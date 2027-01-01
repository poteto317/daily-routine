/** @jest-environment node */
// 実物の https はテストで読み込めない依存を持つため、HttpsError だけを差し替える
jest.mock("firebase-functions/v2/https", () => ({
  HttpsError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

import { createHash } from "node:crypto";
import type { Firestore } from "../../adminSdk";
import { createFakeFirestore } from "../../agentApi/__tests__/fakeFirestore";
import {
  consumePhotoQuota,
  PHOTO_DAILY_LIMIT,
  PHOTO_TOTAL_DAILY_LIMIT,
} from "../consumePhotoQuota";

const path = (uid: string) =>
  `workoutPhotoUsage/${createHash("sha256").update(uid).digest("hex")}`;
/** JST の 2026-12-23 12:00 */
const NOW = Date.parse("2026-12-23T03:00:00Z");

const setup = (docs: Record<string, Record<string, unknown>> = {}) => {
  const fake = createFakeFirestore(docs);
  const db = fake.db as unknown as Firestore;
  const consume = (uid = "u1", nowMs = NOW) =>
    consumePhotoQuota(db, "workoutPhotoUsage", uid, nowMs);
  return { fake, consume };
};

describe("consumePhotoQuota", () => {
  it("初回は JST の日付と回数 1 を書く", async () => {
    const { fake, consume } = setup();
    await consume();
    expect(fake.get(path("u1"))).toEqual({ date: "2026-12-23", count: 1 });
  });

  it("20 回目は通り、21 回目は書かずに resource-exhausted にする", async () => {
    expect(PHOTO_DAILY_LIMIT).toBe(20);
    const { fake, consume } = setup({
      [path("u1")]: { date: "2026-12-23", count: 19 },
    });
    await consume();
    expect(fake.get(path("u1"))).toEqual({ date: "2026-12-23", count: 20 });
    const writes = fake.writes.length;
    await expect(consume()).rejects.toMatchObject({
      code: "resource-exhausted",
    });
    expect(fake.writes).toHaveLength(writes);
  });

  it("JST の日付が変わると 1 から数え直す", async () => {
    const { fake, consume } = setup({
      [path("u1")]: { date: "2026-12-23", count: 20 },
    });
    await expect(
      consume("u1", Date.parse("2026-12-23T14:59:59.999Z")),
    ).rejects.toMatchObject({ code: "resource-exhausted" });
    await consume("u1", Date.parse("2026-12-23T15:00:00Z"));
    expect(fake.get(path("u1"))).toEqual({ date: "2026-12-24", count: 1 });
  });

  it.each([-1, 1.5, "3", null])(
    "回数が不正な値（%p）なら 1 から数え直す",
    async (count) => {
      const { fake, consume } = setup({
        [path("u1")]: { date: "2026-12-23", count },
      });
      await consume();
      expect(fake.get(path("u1"))).toEqual({ date: "2026-12-23", count: 1 });
    },
  );

  it("全利用者の合計が上限なら、未使用の利用者も書かずに拒否する", async () => {
    const { fake, consume } = setup({
      "workoutPhotoUsage/_total": {
        date: "2026-12-23",
        count: PHOTO_TOTAL_DAILY_LIMIT - 1,
      },
    });
    await consume("u1");
    const writes = fake.writes.length;
    await expect(consume("u2")).rejects.toMatchObject({
      code: "resource-exhausted",
    });
    expect(fake.writes).toHaveLength(writes);
    await consume("u2", Date.parse("2026-12-24T03:00:00Z"));
    expect(fake.get("workoutPhotoUsage/_total")).toEqual({
      date: "2026-12-24",
      count: 1,
    });
  });

  it("利用者ごとに別の文書で数える", async () => {
    const { fake, consume } = setup({
      [path("u1")]: { date: "2026-12-23", count: 20 },
    });
    await consume("u2");
    expect(fake.get(path("u2"))).toEqual({ date: "2026-12-23", count: 1 });
  });
});
