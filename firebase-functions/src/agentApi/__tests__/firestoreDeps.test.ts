/** @jest-environment node */
import { hashApiKey } from "../apiKey";
import { createFirestoreHandlerDeps } from "../firestoreDeps";
import { createFakeFirestore } from "./fakeFirestore";

jest.mock("../accountStatus", () => ({ isAccountActive: async () => true }));

const KEY = `drk_${"A".repeat(43)}`;

const writeDeps = {
  now: () => 5000,
  serverTimestamp: () => "SERVER_TS",
};

const setup = (initial: Record<string, Record<string, unknown>>) => {
  const fake = createFakeFirestore(initial);
  return { fake, deps: createFirestoreHandlerDeps(fake.db, writeDeps) };
};

describe("createFirestoreHandlerDeps", () => {
  it("resolveKey は注入時計で expiresAt を判定する", async () => {
    const expiresAt = { toMillis: () => 5000 };
    const { deps } = setup({
      [`apiKeys/${hashApiKey(KEY)}`]: { uid: "u1", expiresAt },
    });
    // writeDeps.now は 5000 → nowMs >= expiresAt で null
    await expect(deps.resolveKey(KEY)).resolves.toBeNull();

    const future = createFakeFirestore({
      [`apiKeys/${hashApiKey(KEY)}`]: {
        uid: "u1",
        expiresAt: { toMillis: () => 5001 },
      },
    });
    const futureDeps = createFirestoreHandlerDeps(future.db, writeDeps);
    await expect(futureDeps.resolveKey(KEY)).resolves.toEqual({
      uid: "u1",
      readOnly: false,
      keyHash: hashApiKey(KEY),
    });
    expect(future.writes).toEqual([]);
    await expect(
      futureDeps.resolveKey(`drk_${"B".repeat(43)}`),
    ).resolves.toBeNull();
  });

  it("recordKeyUse は注入したサーバー時刻を利用時刻に書く", async () => {
    const path = `apiKeys/${hashApiKey(KEY)}`;
    const { fake, deps } = setup({ [path]: { uid: "u1" } });
    await deps.recordKeyUse(hashApiKey(KEY));
    expect(fake.get(path)).toEqual({ uid: "u1", lastUsedAt: "SERVER_TS" });
  });

  it("scope を持つキーは readOnly として解決する", async () => {
    const { deps } = setup({
      [`apiKeys/${hashApiKey(KEY)}`]: {
        uid: "u1",
        expiresAt: { toMillis: () => 5001 },
        scope: "read",
      },
    });
    await expect(deps.resolveKey(KEY)).resolves.toEqual({
      uid: "u1",
      readOnly: true,
      keyHash: hashApiKey(KEY),
    });
  });

  it("readData は fieldMask で指定したフィールドだけ返し、無ければ null", async () => {
    const { deps } = setup({
      "users/u1": { budgetCategories: [], journalHistory: { big: true } },
    });
    await expect(deps.readData("u1", ["budgetCategories"])).resolves.toEqual({
      budgetCategories: [],
    });
    await expect(deps.readData("u2", ["budgetCategories"])).resolves.toBeNull();
  });

  it("runWrite はトランザクションで書き込み、同期メタ情報を更新する", async () => {
    const { fake, deps } = setup({
      "users/u1": {
        routines: [],
        budgetCategories: [],
        lastModified: 1000,
        deviceId: "device-a",
      },
    });
    const outcome = await deps.runWrite(
      "u1",
      () => ({
        status: 200,
        body: {},
        changes: { budgetCategories: [{ id: "c1" }] },
      }),
      ["budgetCategories", "lastModified"],
    );

    expect(outcome.status).toBe(200);
    expect(fake.get("users/u1")).toMatchObject({
      budgetCategories: [{ id: "c1" }],
      lastModified: 5000,
      deviceId: "api",
      updatedAt: "SERVER_TS",
    });
  });

  it("runWrite は users/{uid} が無ければ no_sync_data で失敗する", async () => {
    const { deps } = setup({});
    await expect(
      deps.runWrite("u1", () => ({ status: 200, body: {} }), ["lastModified"]),
    ).rejects.toMatchObject({ status: 404, code: "no_sync_data" });
  });

  it("consumeWriteQuota は注入時計で数え、61 回目は 429", async () => {
    const path = `apiKeys/${hashApiKey(KEY)}`;
    const { fake, deps } = setup({ [path]: { uid: "u1" } });
    for (let count = 0; count < 60; count += 1) {
      await deps.consumeWriteQuota(hashApiKey(KEY));
    }
    await expect(deps.consumeWriteQuota(hashApiKey(KEY))).rejects.toMatchObject(
      { status: 429, retryAfterSeconds: 60 },
    );
    expect(fake.get(path)).toMatchObject({
      writeWindowStart: 5000,
      writeWindowCount: 60,
      lastUsedAt: "SERVER_TS",
    });
  });

  it("now は注入した時計の現在時刻を Date で返す", () => {
    const { deps } = setup({});
    expect(deps.now()).toEqual(new Date(5000));
  });
});
