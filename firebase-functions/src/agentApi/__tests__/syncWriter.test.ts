/** @jest-environment node */
import { ApiError } from "../errors";
import { API_DEVICE_ID, MAX_SYNC_SNAPSHOTS } from "../syncConstants";
import type { OperationOutcome } from "../operations/types";
import type { SyncDocData } from "../syncDoc";
import { applyChanges } from "../syncWriter";
import { createFakeFirestore } from "./fakeFirestore";

const deps = (now: number) => ({
  now: () => now,
  serverTimestamp: () => "SERVER_TS",
});

const fields = ["budgetCategories", "journalHistory", "lastModified"];

const baseDoc = {
  routines: [{ id: "r1" }],
  budgetCategories: [],
  lastModified: 1000,
  deviceId: "device-a",
  updatedAt: "OLD_TS",
};

describe("applyChanges", () => {
  it("changes と同期メタ情報だけを書き、他フィールドは変更しない", async () => {
    const fake = createFakeFirestore({ "users/u1": baseDoc });
    const outcome = await applyChanges(
      fake.db,
      "u1",
      () => ({
        status: 201,
        body: { ok: true },
        changes: { budgetCategories: [{ id: "c1" }] },
      }),
      deps(5000),
      fields,
    );

    expect(outcome.status).toBe(201);
    expect(fake.get("users/u1")).toEqual({
      ...baseDoc,
      budgetCategories: [{ id: "c1" }],
      lastModified: 5000,
      deviceId: API_DEVICE_ID,
      updatedAt: "SERVER_TS",
    });
  });

  it("時計が巻き戻っていても lastModified は既存値 + 1 以上にする", async () => {
    const fake = createFakeFirestore({
      "users/u1": { ...baseDoc, lastModified: 9000 },
    });
    await applyChanges(
      fake.db,
      "u1",
      () => ({ status: 200, body: {}, changes: { budgetCategories: [] } }),
      deps(100),
      fields,
    );
    expect(
      (fake.get("users/u1") as { lastModified: number }).lastModified,
    ).toBe(9001);
  });

  it("変更後の状態をスナップショットとして保存する（メタ情報は除く）", async () => {
    const fake = createFakeFirestore({ "users/u1": baseDoc });
    await applyChanges(
      fake.db,
      "u1",
      () => ({
        status: 200,
        body: {},
        changes: { budgetCategories: [{ id: "c1" }] },
      }),
      deps(5000),
      fields,
    );

    const snapshots = fake.snapshotsOf("u1");
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]).toMatchObject({
      uploadedAt: 5000,
      deviceId: API_DEVICE_ID,
      updatedAt: "SERVER_TS",
      data: { routines: [{ id: "r1" }], budgetCategories: [{ id: "c1" }] },
    });
    const snapshotId = (snapshots[0] as { id: string }).id;
    const payload = fake.get(
      `users/u1/syncSnapshots/${snapshotId}/payload/main`,
    ) as { data: Record<string, unknown> };
    expect(payload.data).toEqual({
      routines: [{ id: "r1" }],
      budgetCategories: [{ id: "c1" }],
    });
    expect("lastModified" in payload.data).toBe(false);
    expect("deviceId" in payload.data).toBe(false);
    expect("updatedAt" in payload.data).toBe(false);
  });

  it("スナップショットは最大件数に収め、古いものから削除する", async () => {
    const initial: Record<string, Record<string, unknown>> = {
      "users/u1": baseDoc,
    };
    for (let index = 1; index <= MAX_SYNC_SNAPSHOTS; index += 1) {
      initial[`users/u1/syncSnapshots/s${index}`] = {
        uploadedAt: index,
        data: {},
      };
    }
    const fake = createFakeFirestore(initial);
    await applyChanges(
      fake.db,
      "u1",
      () => ({ status: 200, body: {}, changes: { budgetCategories: [] } }),
      deps(5000),
      fields,
    );

    const uploadedAts = fake
      .snapshotsOf("u1")
      .map((s) => (s as { uploadedAt: number }).uploadedAt);
    expect(uploadedAts).toEqual([5000, 5, 4, 3, 2]);
  });

  it("最新スナップショットが API 由来なら新規作成せず同じドキュメントを上書きする", async () => {
    const fake = createFakeFirestore({
      "users/u1": baseDoc,
      "users/u1/syncSnapshots/app1": {
        id: "app1",
        uploadedAt: 100,
        deviceId: "device-a",
        data: {},
      },
      "users/u1/syncSnapshots/api1": {
        id: "api1",
        uploadedAt: 900,
        deviceId: API_DEVICE_ID,
        data: { old: true },
      },
      "users/u1/syncSnapshots/api1/payload/main": {
        data: { old: true },
      },
    });
    await applyChanges(
      fake.db,
      "u1",
      () => ({
        status: 200,
        body: {},
        changes: { budgetCategories: [{ id: "c1" }] },
      }),
      deps(5000),
      fields,
    );

    expect(fake.snapshotsOf("u1")).toHaveLength(2);
    expect(fake.get("users/u1/syncSnapshots/app1")).toEqual({
      id: "app1",
      uploadedAt: 100,
      deviceId: "device-a",
      data: {},
    });
    expect(fake.get("users/u1/syncSnapshots/api1")).toEqual({
      id: "api1",
      uploadedAt: 5000,
      deviceId: API_DEVICE_ID,
      data: { old: true, budgetCategories: [{ id: "c1" }] },
      updatedAt: "SERVER_TS",
    });
    expect(fake.get("users/u1/syncSnapshots/api1/payload/main")).toEqual({
      data: { old: true, budgetCategories: [{ id: "c1" }] },
    });
  });

  it("API 由来の最新スナップショットを上書きする場合は上限でも古いものを削除しない", async () => {
    const initial: Record<string, Record<string, unknown>> = {
      "users/u1": baseDoc,
    };
    for (let index = 1; index < MAX_SYNC_SNAPSHOTS; index += 1) {
      initial[`users/u1/syncSnapshots/s${index}`] = {
        uploadedAt: index,
        deviceId: "device-a",
        data: {},
      };
    }
    initial["users/u1/syncSnapshots/api1"] = {
      id: "api1",
      uploadedAt: 900,
      deviceId: API_DEVICE_ID,
      data: {},
    };
    const fake = createFakeFirestore(initial);
    await applyChanges(
      fake.db,
      "u1",
      () => ({ status: 200, body: {}, changes: { budgetCategories: [] } }),
      deps(5000),
      fields,
    );
    const uploadedAts = fake
      .snapshotsOf("u1")
      .map((s) => (s as { uploadedAt: number }).uploadedAt);
    expect(uploadedAts).toEqual([5000, 4, 3, 2, 1]);
  });

  it("最新スナップショットがアプリ端末由来なら新規作成する", async () => {
    const fake = createFakeFirestore({
      "users/u1": baseDoc,
      "users/u1/syncSnapshots/app1": {
        id: "app1",
        uploadedAt: 100,
        deviceId: "device-a",
        data: {},
      },
    });
    await applyChanges(
      fake.db,
      "u1",
      () => ({ status: 200, body: {}, changes: { budgetCategories: [] } }),
      deps(5000),
      fields,
    );
    const snapshots = fake.snapshotsOf("u1") as {
      uploadedAt: number;
      deviceId: string;
    }[];
    expect(snapshots.map((s) => s.uploadedAt)).toEqual([5000, 100]);
    expect(snapshots[0].deviceId).toBe(API_DEVICE_ID);
  });

  it("changes が無ければ何も書き込まない", async () => {
    const fake = createFakeFirestore({ "users/u1": baseDoc });
    const outcome = await applyChanges<OperationOutcome>(
      fake.db,
      "u1",
      () => ({ status: 200, body: { x: 1 } }),
      deps(5000),
      fields,
    );
    expect(outcome.body).toEqual({ x: 1 });
    expect(fake.get("users/u1")).toEqual(baseDoc);
    expect(fake.snapshotsOf("u1")).toHaveLength(0);
  });

  it("変更対象のフィールドが同期ドキュメントに無ければ 409 outdated_sync_data で、何も書き込まない", async () => {
    const { budgetCategories, ...withoutCategories } = baseDoc;
    void budgetCategories;
    const fake = createFakeFirestore({ "users/u1": withoutCategories });
    await expect(
      applyChanges(
        fake.db,
        "u1",
        () => ({
          status: 201,
          body: {},
          changes: { budgetCategories: [{ id: "c1" }] },
        }),
        deps(5000),
        fields,
      ),
    ).rejects.toMatchObject({ status: 409, code: "outdated_sync_data" });
    expect(fake.get("users/u1")).toEqual(withoutCategories);
    expect(fake.snapshotsOf("u1")).toHaveLength(0);
  });

  it("値が null のフィールドも欠損として扱う（アプリの正規化と同じ）", async () => {
    const fake = createFakeFirestore({
      "users/u1": { ...baseDoc, budgetCategories: null },
    });
    await expect(
      applyChanges(
        fake.db,
        "u1",
        () => ({
          status: 200,
          body: {},
          changes: { budgetCategories: [] },
        }),
        deps(5000),
        fields,
      ),
    ).rejects.toMatchObject({ code: "outdated_sync_data" });
  });

  it("複数フィールドを書く操作は、1 つでも欠けていれば中断する", async () => {
    const fake = createFakeFirestore({ "users/u1": baseDoc });
    await expect(
      applyChanges(
        fake.db,
        "u1",
        () => ({
          status: 200,
          body: {},
          changes: { budgetCategories: [], journalHistory: {} },
        }),
        deps(5000),
        fields,
      ),
    ).rejects.toMatchObject({ code: "outdated_sync_data" });
    expect(fake.get("users/u1")).toEqual(baseDoc);
  });

  it("空配列で存在するフィールドには書き込める（欠損と空を区別する）", async () => {
    const fake = createFakeFirestore({
      "users/u1": { ...baseDoc, budgetCategories: [] },
    });
    await expect(
      applyChanges(
        fake.db,
        "u1",
        () => ({
          status: 201,
          body: {},
          changes: { budgetCategories: [{ id: "c1" }] },
        }),
        deps(5000),
        fields,
      ),
    ).resolves.toMatchObject({ status: 201 });
  });

  it("変更が無い操作（一覧など）は、フィールドが欠けていても通る", async () => {
    const fake = createFakeFirestore({ "users/u1": { lastModified: 1000 } });
    const outcome = await applyChanges<OperationOutcome>(
      fake.db,
      "u1",
      () => ({ status: 200, body: {} }),
      deps(5000),
      fields,
    );
    expect(outcome.status).toBe(200);
  });

  it("操作側の検証エラー（400 など）は、欠損の判定より先に返る", async () => {
    const { budgetCategories, ...withoutCategories } = baseDoc;
    void budgetCategories;
    const fake = createFakeFirestore({ "users/u1": withoutCategories });
    await expect(
      applyChanges(
        fake.db,
        "u1",
        () => {
          throw new ApiError(400, "invalid_field", "x");
        },
        deps(5000),
        fields,
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("users/{uid} が無ければ 404 no_sync_data で何も作らない", async () => {
    const fake = createFakeFirestore({});
    await expect(
      applyChanges(
        fake.db,
        "u1",
        () => ({ status: 200, body: {}, changes: { budgetCategories: [] } }),
        deps(5000),
        fields,
      ),
    ).rejects.toMatchObject({ status: 404, code: "no_sync_data" });
    expect(fake.get("users/u1")).toBeUndefined();
  });

  it("build が投げたエラーはそのまま伝播し、書き込まない", async () => {
    const fake = createFakeFirestore({ "users/u1": baseDoc });
    await expect(
      applyChanges(
        fake.db,
        "u1",
        () => {
          throw new Error("boom");
        },
        deps(5000),
        fields,
      ),
    ).rejects.toThrow("boom");
    expect(fake.get("users/u1")).toEqual(baseDoc);
  });
});

describe("applyChanges の部分読みと hot 差分", () => {
  const journalHistory = Object.fromEntries(
    Array.from({ length: 40 }, (_, index) => [
      `day-${index}`,
      [{ id: `j${index}`, text: "あ".repeat(80) }],
    ]),
  );
  const todoList = {
    id: "l1",
    title: "買い物",
    items: [] as unknown[],
    createdAt: "t",
    updatedAt: "t",
  };
  const userDoc = {
    journalHistory,
    routines: [{ id: "r1" }],
    todoLists: [todoList],
    todoCategories: [{ id: "c1", name: "食" }],
    lastModified: 1000,
    deviceId: "device-a",
  };
  const todoFields = ["todoLists", "todoCategories", "lastModified"];

  it("cold は全文 get し、無関係フィールドを current とスナップショットに残す", async () => {
    let seen: SyncDocData = {};
    const fake = createFakeFirestore({
      "users/u1": userDoc,
      "users/u1/syncSnapshots/app1": {
        id: "app1",
        uploadedAt: 100,
        deviceId: "phone",
        data: { routines: [{ id: "r1" }] },
      },
    });
    await applyChanges(
      fake.db,
      "u1",
      (data) => {
        seen = data;
        return {
          status: 200,
          body: {},
          changes: { todoLists: [{ ...todoList, title: "更新" }] },
        };
      },
      deps(5000),
      todoFields,
    );

    expect(seen.journalHistory).toEqual(journalHistory);
    expect(seen.routines).toEqual([{ id: "r1" }]);
    expect(
      fake.reads
        .filter((read) => read.path === "users/u1")
        .map((read) => read.kind),
    ).toEqual(["get"]);
    expect(fake.reads.some((read) => read.kind === "getAll")).toBe(false);
    const created = fake
      .snapshotsOf("u1")
      .find(
        (snapshot) => (snapshot as { uploadedAt?: number }).uploadedAt === 5000,
      ) as { data: SyncDocData };
    expect(created.data.journalHistory).toEqual(journalHistory);
    expect(created.data.routines).toEqual([{ id: "r1" }]);
    expect(created.data.todoLists).toEqual([{ ...todoList, title: "更新" }]);
  });

  it("hot は getAll の fieldMask で読み、無関係キーを current に載せない", async () => {
    const fake = createFakeFirestore({
      "users/u1": { ...userDoc, deviceId: API_DEVICE_ID },
      "users/u1/syncSnapshots/api1": {
        id: "api1",
        uploadedAt: 900,
        deviceId: API_DEVICE_ID,
        data: {
          journalHistory,
          routines: [{ id: "r1" }],
          todoLists: [todoList],
          todoCategories: [{ id: "c1", name: "食" }],
        },
      },
      "users/u1/syncSnapshots/api1/payload/main": {
        data: {
          journalHistory,
          routines: [{ id: "r1" }],
          todoLists: [todoList],
          todoCategories: [{ id: "c1", name: "食" }],
        },
      },
    });
    let seen: SyncDocData = {};
    await applyChanges(
      fake.db,
      "u1",
      (data) => {
        seen = data;
        return {
          status: 200,
          body: {},
          changes: { todoLists: [{ ...todoList, title: "更新" }] },
        };
      },
      deps(5000),
      todoFields,
    );

    expect(todoFields).toContain("lastModified");
    expect(seen.journalHistory).toBeUndefined();
    expect(seen.routines).toBeUndefined();
    expect(seen.todoLists).toEqual([todoList]);
    expect(seen.lastModified).toBe(1000);
    const userReads = fake.reads.filter((read) => read.path === "users/u1");
    expect(userReads.map((read) => read.kind)).toEqual(["getAll"]);
    expect(userReads[0]?.fieldMask).toEqual(todoFields);
    const stored = fake.get("users/u1/syncSnapshots/api1") as {
      data: SyncDocData;
    };
    const payload = fake.get("users/u1/syncSnapshots/api1/payload/main") as {
      data: SyncDocData;
    };
    expect(stored.data.journalHistory).toEqual(journalHistory);
    expect(stored.data.routines).toEqual([{ id: "r1" }]);
    expect(stored.data.todoLists).toEqual([{ ...todoList, title: "更新" }]);
    expect(payload.data.journalHistory).toEqual(journalHistory);
    expect(payload.data.routines).toEqual([{ id: "r1" }]);
    expect(payload.data.todoLists).toEqual([{ ...todoList, title: "更新" }]);
  });

  it("payload 欠落の API 最新は全文 current を基点に二重 set する", async () => {
    const fake = createFakeFirestore({
      "users/u1": userDoc,
      "users/u1/syncSnapshots/api1": {
        id: "api1",
        uploadedAt: 900,
        deviceId: API_DEVICE_ID,
        data: { thin: true },
      },
    });
    await applyChanges(
      fake.db,
      "u1",
      (data) => ({
        status: 200 as const,
        body: {},
        changes: {
          todoLists: [
            { ...(data.todoLists as (typeof todoList)[])[0], title: "欠落" },
          ],
        },
      }),
      deps(5000),
      todoFields,
    );
    const stored = fake.get("users/u1/syncSnapshots/api1") as {
      data: SyncDocData;
    };
    expect(stored.data.journalHistory).toEqual(journalHistory);
    expect(stored.data.thin).toBeUndefined();
    expect(fake.get("users/u1/syncSnapshots/api1/payload/main")).toEqual({
      data: expect.objectContaining({
        journalHistory,
        todoLists: [{ ...todoList, title: "欠落" }],
      }),
    });
  });

  it("hot 2 回目の読取とスナップショット書き込みは全文より小さい", async () => {
    const fake = createFakeFirestore({ "users/u1": userDoc });
    const retitle = (title: string) => (data: SyncDocData) => ({
      status: 200 as const,
      body: {},
      changes: {
        todoLists: [{ ...(data.todoLists as (typeof todoList)[])[0], title }],
      },
    });
    await applyChanges(fake.db, "u1", retitle("1回目"), deps(2000), todoFields);

    const fullBytes = JSON.stringify(fake.get("users/u1")).length;
    fake.reads.length = 0;
    fake.writes.length = 0;
    await applyChanges(fake.db, "u1", retitle("2回目"), deps(3000), todoFields);

    const masked = fake.reads.find(
      (read) => read.kind === "getAll" && read.path === "users/u1",
    );
    expect(masked?.fieldMask).toEqual(todoFields);
    expect(masked?.fieldMask?.length).toBeLessThan(
      Object.keys(fake.get("users/u1") as object).length,
    );
    expect(masked?.bytes).toBeLessThan(fullBytes);

    const snapshotWrites = fake.writes.filter((write) =>
      write.path.includes("/syncSnapshots/"),
    );
    expect(snapshotWrites.length).toBeGreaterThan(0);
    expect(snapshotWrites.every((write) => write.type === "update")).toBe(true);
    const parentWrite = snapshotWrites.find((write) =>
      /syncSnapshots\/[^/]+$/.test(write.path),
    );
    const payloadWrite = snapshotWrites.find((write) =>
      write.path.endsWith("/payload/main"),
    );
    expect(parentWrite?.fieldCount).toBe(1 + 3);
    expect(payloadWrite?.fieldCount).toBe(1);
    const hotWriteBytes = snapshotWrites.reduce(
      (sum, write) => sum + write.bytes,
      0,
    );
    const snapshot = fake.snapshotsOf("u1")[0];
    expect(hotWriteBytes).toBeLessThan(JSON.stringify(snapshot).length);
    expect((snapshot as { data: SyncDocData }).data.journalHistory).toEqual(
      journalHistory,
    );
    expect(
      (fake.get(`${parentWrite?.path}/payload/main`) as { data: SyncDocData })
        .data.journalHistory,
    ).toEqual(journalHistory);
  });
});
