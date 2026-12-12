/** @jest-environment node */
import { createHash } from "node:crypto";
import type { Firestore } from "../../adminSdk";
import type { Routine } from "../../types";
import { saveNotificationSubscription } from "../storage";

jest.mock("../../adminSdk", () => ({
  FieldValue: { serverTimestamp: () => "SERVER_TIMESTAMP" },
}));

type Stored = { ownerUid: string; updatedAt?: unknown };

const makeDb = () => {
  const subscriptions = new Map<string, Stored>();
  const limit = jest.fn((count: number) => ({ count }));
  const select = jest.fn(() => ({ limit }));
  let queriedOwner = "";
  const where = jest.fn((_field: string, _op: string, uid: string) => {
    queriedOwner = uid;
    return { select };
  });
  const get = jest.fn(async (target: { id?: string; count?: number }) => {
    if (target.id !== undefined) {
      const id = target.id;
      return {
        exists: subscriptions.has(id),
        data: () => subscriptions.get(id),
      };
    }
    const docs = [...subscriptions]
      .filter(([, body]) => body.ownerUid === queriedOwner)
      .slice(0, target.count)
      .map(([id, body]) => ({ ref: { id }, data: () => body }));
    return { docs };
  });
  const set = jest.fn((ref: { id: string }, body: Stored) => {
    subscriptions.set(ref.id, body);
  });
  const remove = jest.fn((ref: { id: string }) => {
    subscriptions.delete(ref.id);
  });
  const doc = jest.fn((id: string) => ({ id }));
  const collection = jest.fn(() => ({ doc, where }));
  // Emulator を必要としない形で、先行トランザクションがコミット済みの状態を後続に渡す。
  let queue: Promise<unknown> = Promise.resolve();
  const runTransaction = jest.fn(
    (
      run: (tx: {
        get: typeof get;
        set: typeof set;
        delete: typeof remove;
      }) => Promise<unknown>,
    ) => {
      const task = queue.then(() => run({ get, set, delete: remove }));
      queue = task.catch(() => undefined);
      return task;
    },
  );
  return {
    db: { collection, runTransaction } as unknown as Firestore,
    collection,
    doc,
    get,
    set,
    where,
    select,
    limit,
    remove,
    subscriptions,
  };
};
const token = "device-registration";
const tokenHash = createHash("sha256").update(token).digest("hex");
const routines = [
  { id: "r1", title: "Routine", startTime: "09:00", daysOfWeek: [1] },
];

it("通知専用コレクションへ、トークンのハッシュをキーに所有者と設定を保存する", async () => {
  const { db, collection, doc, set } = makeDb();

  await expect(
    saveNotificationSubscription(db, "owner", token, routines),
  ).resolves.toBe(true);
  expect(collection.mock.calls).toEqual([["notificationSubscriptions"]]);
  expect(doc).toHaveBeenCalledWith(tokenHash);
  expect(set).toHaveBeenCalledWith(
    { id: tokenHash },
    {
      ownerUid: "owner",
      fcmToken: token,
      routines,
      notificationSlots: ["09:00"],
      updatedAt: "SERVER_TIMESTAMP",
    },
  );
});

it("notificationSlots は算出時刻（加算・日跨ぎ）をリテラルで書く", async () => {
  const { db, set } = makeDb();
  const offsetRoutines: Routine[] = [
    {
      id: "add",
      title: "a",
      startTime: "09:50",
      notificationMinutes: 15,
      daysOfWeek: [1],
      isActive: true,
    },
    {
      id: "wrap",
      title: "w",
      startTime: "23:50",
      notificationMinutes: 20,
      daysOfWeek: [1],
      isActive: true,
    },
  ];
  await expect(
    saveNotificationSubscription(db, "owner", token, offsetRoutines),
  ).resolves.toBe(true);
  expect(set).toHaveBeenCalledWith(
    { id: tokenHash },
    expect.objectContaining({
      notificationSlots: ["00:10", "10:05"],
    }),
  );
});

it("routines が空なら notificationSlots も空配列で上書きする", async () => {
  const { db, set } = makeDb();
  await expect(
    saveNotificationSubscription(db, "owner", token, []),
  ).resolves.toBe(true);
  expect(set).toHaveBeenCalledWith(
    { id: tokenHash },
    expect.objectContaining({
      routines: [],
      notificationSlots: [],
    }),
  );
});

it("同じ端末を2人が登録しても、先に確定した所有者の書き込みだけを通す", async () => {
  const { db, set, subscriptions } = makeDb();
  const register = (uid: string, fcmToken: string) =>
    saveNotificationSubscription(db, uid, fcmToken, []);
  await expect(
    Promise.all([register("first", token), register("second", token)]),
  ).resolves.toEqual([true, false]);
  expect(set).toHaveBeenCalledTimes(1);
  expect(subscriptions.get(tokenHash)?.ownerUid).toBe("first");

  await expect(register("first", token)).resolves.toBe(true);
  await expect(register("first", "second-device")).resolves.toBe(true);
  expect(subscriptions.size).toBe(2);
});

const seed = (
  subscriptions: Map<string, Stored>,
  ownerUid: string,
  count: number,
) => {
  for (let i = 0; i < count; i += 1) {
    subscriptions.set(`${ownerUid}-${i}`, {
      ownerUid,
      updatedAt: { toMillis: () => 1000 + i },
    });
  }
};

it("10 件ある利用者の新規登録は、最も古い 1 件を削除して保存する", async () => {
  const { db, where, select, limit, remove, subscriptions } = makeDb();
  seed(subscriptions, "owner", 10);
  seed(subscriptions, "other", 10);
  await expect(
    saveNotificationSubscription(db, "owner", token, routines),
  ).resolves.toBe(true);
  expect(where).toHaveBeenCalledWith("ownerUid", "==", "owner");
  expect(select).toHaveBeenCalledWith("updatedAt");
  expect(limit).toHaveBeenCalledWith(109);
  expect(remove.mock.calls).toEqual([[{ id: "owner-0" }]]);
  expect(subscriptions.has(tokenHash)).toBe(true);
  expect(subscriptions.size).toBe(20);
});

it("自分の既存ドキュメントの更新では問い合わせも削除もしない", async () => {
  const { db, where, remove, subscriptions } = makeDb();
  seed(subscriptions, "owner", 10);
  subscriptions.set(tokenHash, { ownerUid: "owner" });
  await saveNotificationSubscription(db, "owner", token, routines);
  expect(where).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it("所有者が違う登録は拒否し、何も削除しない", async () => {
  const { db, where, remove, subscriptions } = makeDb();
  seed(subscriptions, "owner", 10);
  subscriptions.set(tokenHash, { ownerUid: "someone" });
  await expect(
    saveNotificationSubscription(db, "owner", token, routines),
  ).resolves.toBe(false);
  expect(where).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it("読み取りをすべて終えてから削除と書き込みをする", async () => {
  const { db, get, set, remove, subscriptions } = makeDb();
  seed(subscriptions, "owner", 10);
  await saveNotificationSubscription(db, "owner", token, routines);
  const lastRead = Math.max(...get.mock.invocationCallOrder);
  expect(lastRead).toBeLessThan(remove.mock.invocationCallOrder[0]);
  expect(lastRead).toBeLessThan(set.mock.invocationCallOrder[0]);
});
