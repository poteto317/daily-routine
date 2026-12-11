/** @jest-environment node */
import {
  FieldPath,
  type CollectionReference,
  type QueryDocumentSnapshot,
  type Transaction,
} from "../../adminSdk";
import { saveApiSnapshot, toSnapshotPayload } from "../snapshotWriter";
import { API_DEVICE_ID, MAX_SYNC_SNAPSHOTS } from "../syncConstants";

type FakeSnapshotDoc = {
  id: string;
  ref: {
    path: string;
    collection: (name: string) => {
      doc: (docId: string) => { path: string };
    };
  };
  data: () => Record<string, unknown>;
};

const snapshotDoc = (
  id: string,
  deviceId: string | undefined,
): FakeSnapshotDoc => {
  const path = `users/u1/syncSnapshots/${id}`;
  return {
    id,
    ref: {
      path,
      collection: (name: string) => ({
        doc: (docId: string) => ({ path: `${path}/${name}/${docId}` }),
      }),
    },
    data: () => (deviceId === undefined ? {} : { deviceId }),
  };
};

const withPayloadCollection = (path: string, id: string) => ({
  id,
  path,
  collection: (name: string) => ({
    doc: (docId: string) => ({ path: `${path}/${name}/${docId}` }),
  }),
});

const setup = (existing: FakeSnapshotDoc[]) => {
  const transaction = { set: jest.fn(), delete: jest.fn(), update: jest.fn() };
  const newRef = withPayloadCollection(
    "users/u1/syncSnapshots/new-id",
    "new-id",
  );
  const snapshotsRef = { doc: jest.fn(() => newRef) };
  const save = (
    data: Record<string, unknown> = { budgetCategories: [] },
    extra: {
      mode?: "hot" | "cold";
      changes?: Record<string, unknown>;
      payloadBase?: Record<string, unknown>;
    } = {},
  ) =>
    saveApiSnapshot({
      transaction: transaction as unknown as Transaction,
      snapshotsRef: snapshotsRef as unknown as CollectionReference,
      existing: existing as unknown as QueryDocumentSnapshot[],
      data,
      lastModified: 5000,
      serverTimestamp: "SERVER_TS",
      mode: "cold",
      ...extra,
    });
  return { transaction, snapshotsRef, newRef, save };
};

describe("toSnapshotPayload", () => {
  it("同期メタ情報（lastModified / deviceId / updatedAt）だけを除く", () => {
    expect(
      toSnapshotPayload({
        routines: [1],
        lastModified: 1,
        deviceId: "d",
        updatedAt: "t",
      }),
    ).toEqual({ routines: [1] });
  });

  it("元のオブジェクトを変更しない", () => {
    const source = { routines: [1], lastModified: 1 };
    toSnapshotPayload(source);
    expect(source).toEqual({ routines: [1], lastModified: 1 });
  });
});

describe("saveApiSnapshot", () => {
  it("既存が無ければ新規作成する（削除なし）", () => {
    const { transaction, newRef, save } = setup([]);
    save({ budgetCategories: [], lastModified: 1 });

    expect(transaction.delete).not.toHaveBeenCalled();
    expect(transaction.set).toHaveBeenCalledWith(newRef, {
      id: "new-id",
      uploadedAt: 5000,
      deviceId: API_DEVICE_ID,
      data: { budgetCategories: [] },
      updatedAt: "SERVER_TS",
    });
    expect(transaction.set).toHaveBeenCalledWith(
      newRef.collection("payload").doc("main"),
      { data: { budgetCategories: [] } },
    );
  });

  it("最新がアプリ由来なら新規作成し、上限を超える古いものを削除する", () => {
    const existing = Array.from({ length: MAX_SYNC_SNAPSHOTS }, (_, index) =>
      snapshotDoc(`s${index}`, "device-a"),
    );
    const { transaction, newRef, save } = setup(existing);
    save();

    expect(transaction.delete).toHaveBeenCalledTimes(2);
    expect(transaction.delete).toHaveBeenCalledWith(
      existing[4].ref.collection("payload").doc("main"),
    );
    expect(transaction.delete).toHaveBeenCalledWith(existing[4].ref);
    expect(transaction.set).toHaveBeenCalledTimes(2);
    expect(transaction.set.mock.calls[0][0]).toBe(newRef);
  });

  it("最新に deviceId が無い場合もアプリ由来と同じく新規作成する", () => {
    const { transaction, newRef, save } = setup([snapshotDoc("s0", undefined)]);
    save();
    expect(transaction.set.mock.calls[0][0]).toBe(newRef);
  });

  it("hot は親と payload の data.<k> を FieldPath で更新し、渡した全文は書かない", () => {
    const latest = snapshotDoc("api-latest", API_DEVICE_ID);
    const { transaction, snapshotsRef, save } = setup([latest]);
    save(
      {
        budgetCategories: [{ id: "c1" }],
        routines: [{ id: "from-user" }],
      },
      { mode: "hot", changes: { budgetCategories: [{ id: "c1" }] } },
    );

    expect(snapshotsRef.doc).not.toHaveBeenCalled();
    expect(transaction.set).not.toHaveBeenCalled();
    expect(transaction.delete).not.toHaveBeenCalled();
    expect(transaction.update).toHaveBeenCalledTimes(2);

    const parentArgs = transaction.update.mock.calls[0];
    expect(parentArgs[0]).toBe(latest.ref);
    expect(parentArgs).toEqual(
      expect.arrayContaining([
        "uploadedAt",
        5000,
        "deviceId",
        API_DEVICE_ID,
        "updatedAt",
        "SERVER_TS",
      ]),
    );
    const fieldPathsOf = (args: unknown[]) =>
      args
        .filter((arg) => arg instanceof FieldPath)
        .map((arg) => (arg as FieldPath & { segments: string[] }).segments);
    expect(fieldPathsOf(parentArgs)).toEqual([["data", "budgetCategories"]]);
    expect(parentArgs).toContainEqual([{ id: "c1" }]);
    expect(JSON.stringify(parentArgs)).not.toContain("from-user");

    const payloadArgs = transaction.update.mock.calls[1];
    expect(payloadArgs[0]).toEqual(
      latest.ref.collection("payload").doc("main"),
    );
    expect(fieldPathsOf(payloadArgs)).toEqual([["data", "budgetCategories"]]);
    expect(payloadArgs).toContainEqual([{ id: "c1" }]);
  });

  it("hot の FieldPath 数は changes のキー数と一致する", () => {
    const latest = snapshotDoc("api-latest", API_DEVICE_ID);
    const { transaction, save } = setup([latest]);
    save(
      {},
      {
        mode: "hot",
        changes: { budgetCategories: [], journalHistory: { a: 1 } },
      },
    );
    const fieldPathCount = (args: unknown[]) =>
      args.filter((arg) => arg instanceof FieldPath).length;
    expect(fieldPathCount(transaction.update.mock.calls[0])).toBe(2);
    expect(fieldPathCount(transaction.update.mock.calls[1])).toBe(2);
  });

  it("payload 欠落時は渡し済みの全文基点で二重 set する", () => {
    const latest = snapshotDoc("api-latest", API_DEVICE_ID);
    const { transaction, save } = setup([latest]);
    const parentData = {
      routines: [{ id: "from-parent" }],
      budgetCategories: [{ id: "old" }],
      journalHistory: { kept: true },
    };
    save(
      {
        budgetCategories: [{ id: "new" }],
        routines: [{ id: "from-user" }],
        journalHistory: { fromUser: true },
      },
      {
        mode: "hot",
        changes: { budgetCategories: [{ id: "new" }] },
        payloadBase: parentData,
      },
    );

    const merged = {
      routines: [{ id: "from-parent" }],
      budgetCategories: [{ id: "new" }],
      journalHistory: { kept: true },
    };
    expect(transaction.update).not.toHaveBeenCalled();
    expect(transaction.set).toHaveBeenCalledWith(latest.ref, {
      id: "api-latest",
      uploadedAt: 5000,
      deviceId: API_DEVICE_ID,
      data: merged,
      updatedAt: "SERVER_TS",
    });
    expect(transaction.set).toHaveBeenCalledWith(
      latest.ref.collection("payload").doc("main"),
      { data: merged },
    );
  });

  it("API 由来が最新でなければ（2 番目以降が API でも）上書きしない", () => {
    const existing = [
      snapshotDoc("s0", "device-a"),
      snapshotDoc("s1", API_DEVICE_ID),
    ];
    const { transaction, newRef, save } = setup(existing);
    save();
    expect(transaction.set.mock.calls[0][0]).toBe(newRef);
  });
});
