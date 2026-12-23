/** @jest-environment node */
import {
  consumeWriteQuota,
  decideWrite,
  WRITE_LIMIT_PER_WINDOW,
  WRITE_WINDOW_MS,
} from "../writeRateLimit";
import { createFakeFirestore } from "./fakeFirestore";

const NOW = 1_000_000;
const PATH = "apiKeys/hash-1";

const fresh = (nowMs: number) => ({
  allowed: true,
  next: { writeWindowStart: nowMs, writeWindowCount: 1 },
});

describe("decideWrite", () => {
  it("上限は 60,000 ms の区間に 60 回", () => {
    expect(WRITE_LIMIT_PER_WINDOW).toBe(60);
    expect(WRITE_WINDOW_MS).toBe(60_000);
  });

  it("欄が無い 1 回目は新しい区間にする", () => {
    expect(decideWrite({}, NOW)).toEqual(fresh(NOW));
  });

  it("60 回目まで許可し、区間の開始は変えない", () => {
    expect(
      decideWrite({ writeWindowStart: NOW, writeWindowCount: 59 }, NOW + 10),
    ).toEqual({
      allowed: true,
      next: { writeWindowStart: NOW, writeWindowCount: 60 },
    });
  });

  it.each([
    [0, 60],
    [1, 60],
    [1000, 59],
    [59_000, 1],
    [59_999, 1],
  ])(
    "61 回目は開始から %i ms で拒否し、残り %i 秒（切り上げ）",
    (elapsed, retryAfterSeconds) => {
      expect(
        decideWrite(
          { writeWindowStart: NOW, writeWindowCount: 60 },
          NOW + elapsed,
        ),
      ).toEqual({ allowed: false, retryAfterSeconds });
    },
  );

  it("開始からちょうど 60,000 ms で新しい区間にする", () => {
    expect(
      decideWrite(
        { writeWindowStart: NOW, writeWindowCount: 60 },
        NOW + 60_000,
      ),
    ).toEqual(fresh(NOW + 60_000));
  });

  it.each([
    { writeWindowStart: "1000000", writeWindowCount: 60 },
    { writeWindowStart: NOW, writeWindowCount: "60" },
    { writeWindowStart: Number.NaN, writeWindowCount: 60 },
    { writeWindowStart: NOW, writeWindowCount: Number.POSITIVE_INFINITY },
    { writeWindowStart: NOW },
    { writeWindowCount: 60 },
    { writeWindowStart: null, writeWindowCount: null },
  ])("欄が数値でない %j は新しい区間にする", (data) => {
    expect(decideWrite(data, NOW)).toEqual(fresh(NOW));
  });

  it("開始時刻が 60 秒未満だけ先なら同じ区間で、残り秒数は 60 が上限", () => {
    const writeWindowStart = NOW + 59_999;
    expect(
      decideWrite({ writeWindowStart, writeWindowCount: 60 }, NOW),
    ).toEqual({ allowed: false, retryAfterSeconds: 60 });
    expect(decideWrite({ writeWindowStart, writeWindowCount: 1 }, NOW)).toEqual(
      {
        allowed: true,
        next: { writeWindowStart, writeWindowCount: 2 },
      },
    );
  });

  it("開始時刻が 60 秒以上先なら新しい区間にする", () => {
    expect(
      decideWrite(
        { writeWindowStart: NOW + 60_000, writeWindowCount: 60 },
        NOW,
      ),
    ).toEqual(fresh(NOW));
  });
});

describe("consumeWriteQuota", () => {
  it("回数の 2 欄と利用時刻を 1 回の update で書き、他の欄は保つ", async () => {
    const fake = createFakeFirestore({ [PATH]: { uid: "u1" } });
    await consumeWriteQuota(fake.db, "hash-1", NOW, "SERVER_TS");
    await consumeWriteQuota(fake.db, "hash-1", NOW + 1, "SERVER_TS");

    expect(fake.get(PATH)).toEqual({
      uid: "u1",
      writeWindowStart: NOW,
      writeWindowCount: 2,
      lastUsedAt: "SERVER_TS",
    });
    expect(fake.writes.map((write) => [write.type, write.fieldCount])).toEqual([
      ["update", 3],
      ["update", 3],
    ]);
  });

  it("上限を超えた場合は 429 で、欄を変えない", async () => {
    const data = { uid: "u1", writeWindowStart: NOW, writeWindowCount: 60 };
    const fake = createFakeFirestore({ [PATH]: data });

    await expect(
      consumeWriteQuota(fake.db, "hash-1", NOW + 30_000, "SERVER_TS"),
    ).rejects.toMatchObject({
      status: 429,
      code: "rate_limited",
      retryAfterSeconds: 30,
    });
    expect(fake.get(PATH)).toEqual(data);
    expect(fake.writes).toHaveLength(0);
  });

  it("ドキュメントが無ければ 401 で、作らない", async () => {
    const fake = createFakeFirestore({});

    await expect(
      consumeWriteQuota(fake.db, "hash-1", NOW, "SERVER_TS"),
    ).rejects.toMatchObject({ status: 401, code: "unauthorized" });
    expect(fake.get(PATH)).toBeUndefined();
    expect(fake.writes).toHaveLength(0);
  });
});
