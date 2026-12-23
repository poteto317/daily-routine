/** @jest-environment node */
import * as logger from "firebase-functions/logger";
import { recordKeyUse } from "../apiKeyUsage";
import { createFakeFirestore } from "./fakeFirestore";

jest.mock("firebase-functions/logger", () => ({ error: jest.fn() }));

const PATH = "apiKeys/hash-1";

describe("recordKeyUse", () => {
  beforeEach(() => jest.clearAllMocks());

  it("利用時刻だけを更新する", async () => {
    const fake = createFakeFirestore({ [PATH]: { uid: "u1" } });
    await recordKeyUse(fake.db, "hash-1", "SERVER_TS");
    expect(fake.get(PATH)).toEqual({ uid: "u1", lastUsedAt: "SERVER_TS" });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("失敗しても投げず、ハッシュと原因を記録する", async () => {
    const err = new Error("unavailable");
    const fake = createFakeFirestore(
      { [PATH]: { uid: "u1" } },
      {
        before: () => {
          throw err;
        },
      },
    );
    await expect(
      recordKeyUse(fake.db, "hash-1", "SERVER_TS"),
    ).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith(expect.any(String), {
      keyHash: "hash-1",
      err,
    });
  });

  it("消えたキーの文書を作り直さない", async () => {
    const fake = createFakeFirestore({});
    await recordKeyUse(fake.db, "hash-1", "SERVER_TS");
    expect(fake.get(PATH)).toBeUndefined();
  });
});
