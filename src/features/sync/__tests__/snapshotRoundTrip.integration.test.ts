/**
 * 同期スナップショットの結合テスト
 *
 * ローカル保存 → アップロード → 履歴の取得・復元・削除 → ダウンロード の流れを、
 * Firestore だけメモリ上のフェイクに置き換えて検証する。
 * ルーティン・Todo の storage、ユーザー別キーへの移行、同期状態の保存は本物を使う。
 */
import { SETTINGS_UPDATED_EVENT } from "@/features/settings/storage";
import { EMPTY_TRANSFER_OPTIONS } from "@/features/settings/state/constants";
import { importSelectedData } from "@/features/settings/state/dataTransferHelpers";
import { regular } from "@/features/shopping/__fixtures__/shopping";
import {
  saveShoppingItems,
  SHOPPING_UPDATED_EVENT,
} from "@/features/shopping/storage";
import { waitFor } from "@testing-library/react";
import {
  getMonthlyHistory,
  getRoutines,
  saveMonthlyHistory,
  saveRoutines,
} from "@/features/routine/storage";
import { getTodoLists, saveTodoLists } from "@/features/todo-lists/storage";
import {
  getCurrentUserId,
  getLocalDataUpdatedAt,
  setCurrentUserId,
} from "@/lib/storage/core";
import {
  applySyncSnapshot,
  deleteSyncSnapshot,
  downloadFromFirestore,
  getSyncSnapshots,
  getSyncStatus,
  uploadToFirestore,
} from "../sync";
import { resetUploadEchoForTests } from "../sync/pendingUploadEcho";
import {
  deleteSnapshot,
  deleteSnapshotAndPromoteNext,
  readSnapshot,
  saveUploadWithSnapshot,
} from "../sync/snapshotStore";
import { setSyncStatus } from "../sync/statusStore";
import { routineFixture, todoListFixture } from "./sync.test.fixtures";

type MockDocData = Record<string, unknown>;

/** Firestore のドキュメントをパス（users/{uid}/syncSnapshots/{id} など）で保持する */
const mockFirestoreDocs = new Map<string, MockDocData>();

/** トランザクションの読み取りと確定の間に、別の端末の更新などを挟む */
const mockBeforeCommit = jest.fn(async () => {});

/** 購読が最後に受け取った古い内容。あれば、購読中の文書の通常の読み取りはこれを返す */
const mockStaleDocs = new Map<string, MockDocData | undefined>();

jest.mock("firebase/firestore", () => {
  type CollectionRef = { type: "collection"; path: string };
  type DocRef = { type: "doc"; path: string; id: string };
  type OrderedQuery = {
    collectionRef: CollectionRef;
    order: { field: string; direction: "asc" | "desc" };
    max?: { count: number };
  };
  let autoId = 0;

  const toSnapshot = (path: string) => {
    const data = mockFirestoreDocs.get(path);
    return {
      id: path.split("/").pop()!,
      exists: () => data !== undefined,
      data: () => data,
      metadata: { hasPendingWrites: false },
    };
  };

  const readCurrent = async (ref: DocRef) => toSnapshot(ref.path);

  const getDocFromServer = async (ref: DocRef) => {
    if (!mockStaleDocs.has(ref.path)) return readCurrent(ref);
    const stale = mockStaleDocs.get(ref.path);
    return {
      ...toSnapshot(ref.path),
      exists: () => stale !== undefined,
      data: () => stale,
    };
  };

  const isDirectChild = (collectionPath: string, path: string) =>
    path.startsWith(`${collectionPath}/`) &&
    !path.slice(collectionPath.length + 1).includes("/");

  return {
    collection: (_db: unknown, ...segments: string[]): CollectionRef => ({
      type: "collection",
      path: segments.join("/"),
    }),
    doc: (
      parent: CollectionRef | DocRef | unknown,
      ...segments: string[]
    ): DocRef => {
      const parentTyped = parent as CollectionRef | DocRef | undefined;
      const base =
        parentTyped?.type === "collection" || parentTyped?.type === "doc"
          ? [parentTyped.path]
          : [];
      const ids = segments.length > 0 ? segments : [`auto-${++autoId}`];
      const path = [...base, ...ids].join("/");
      return { type: "doc", path, id: ids[ids.length - 1]! };
    },
    orderBy: (field: string, direction: "asc" | "desc") => ({
      field,
      direction,
    }),
    query: (
      collectionRef: CollectionRef,
      order: OrderedQuery["order"],
      max?: OrderedQuery["max"],
    ): OrderedQuery => ({ collectionRef, order, max }),
    limit: (count: number) => ({ count }),
    getDocFromServer,
    getDocsFromServer: async (target: OrderedQuery | CollectionRef) => {
      if (!("collectionRef" in target)) {
        const docs = [...mockFirestoreDocs.keys()]
          .filter((path) => isDirectChild(target.path, path))
          .map(toSnapshot);
        return { docs, empty: docs.length === 0 };
      }
      const { collectionRef, order, max } = target;
      const sign = order.direction === "desc" ? -1 : 1;
      const docs = [...mockFirestoreDocs.keys()]
        .filter((path) => isDirectChild(collectionRef.path, path))
        .map(toSnapshot)
        .sort(
          (left, right) =>
            sign *
            (Number(left.data()![order.field]) -
              Number(right.data()![order.field])),
        );
      const sliced = docs.slice(0, max?.count);
      return { docs: sliced, empty: sliced.length === 0 };
    },
    // 本物と同じく、読んだ文書が変わっていたら失敗し、書き込みは最後にまとめて反映する
    runTransaction: async (
      _db: unknown,
      update: (transaction: unknown) => Promise<unknown>,
    ) => {
      const reads = new Map<string, MockDocData | undefined>();
      const writes: Array<() => void> = [];
      const result = await update({
        get: async (ref: DocRef) => {
          if (writes.length > 0) throw new Error("書き込みの後は読めない");
          reads.set(ref.path, mockFirestoreDocs.get(ref.path));
          return readCurrent(ref);
        },
        set: (ref: DocRef, data: MockDocData) => {
          writes.push(() => {
            mockFirestoreDocs.set(ref.path, JSON.parse(JSON.stringify(data)));
          });
        },
        delete: (ref: DocRef) => {
          writes.push(() => {
            mockFirestoreDocs.delete(ref.path);
          });
        },
      });
      await mockBeforeCommit();
      for (const [path, data] of reads) {
        if (mockFirestoreDocs.get(path) !== data) {
          throw Object.assign(new Error("aborted"), { code: "aborted" });
        }
      }
      writes.forEach((write) => write());
      return result;
    },
    writeBatch: () => {
      const sets: Array<[DocRef, MockDocData]> = [];
      const deletes: DocRef[] = [];
      return {
        set: (ref: DocRef, data: MockDocData) => {
          sets.push([ref, data]);
        },
        delete: (ref: DocRef) => {
          deletes.push(ref);
        },
        commit: async () => {
          for (const [ref, data] of sets) {
            mockFirestoreDocs.set(ref.path, JSON.parse(JSON.stringify(data)));
          }
          for (const ref of deletes) {
            mockFirestoreDocs.delete(ref.path);
          }
        },
      };
    },
    serverTimestamp: () => "server-timestamp",
    onSnapshot: jest.fn(),
  };
});

jest.mock("@/lib/firebaseFirestore", () => ({
  getFirestoreInstance: () => ({}),
}));

jest.mock("@/lib/firebase", () => ({
  FirebaseError: jest.requireActual("@/lib/firebase-modules/error")
    .FirebaseError,
  getSignedInUser: async () => ({ uid: "user-1" }),
}));

const LATEST_PATH = "users/user-1";

const routineA = { ...routineFixture, id: "routine-a", title: "朝活 A" };
const routineB = { ...routineFixture, id: "routine-b", title: "夜活 B" };

describe("同期スナップショットの保存→復元の流れ", () => {
  let now: number;
  let dateNowSpy: jest.SpyInstance;

  beforeEach(() => {
    localStorage.clear();
    mockFirestoreDocs.clear();
    mockStaleDocs.clear();
    resetUploadEchoForTests();
    setCurrentUserId(null);
    // アップロードごとに uploadedAt が異なるよう、呼ばれるたびに進める
    now = 1_700_000_000_000;
    dateNowSpy = jest.spyOn(Date, "now").mockImplementation(() => (now += 10));
  });

  afterEach(() => {
    dateNowSpy.mockRestore();
    setCurrentUserId(null);
  });

  describe("買い物を含む復元", () => {
    const incoming = {
      routines: [routineB],
      settings: { theme: "dark" },
      todoLists: [],
      shoppingItems: [regular],
      lastModified: 123,
    };
    const options = {
      ...EMPTY_TRANSFER_OPTIONS,
      shoppingList: true,
      settings: true,
      todoLists: true,
      routines: true,
    };
    const restoreFrom = [
      ["最新データ", () => downloadFromFirestore({ reload: false })],
      ["同期履歴", () => applySyncSnapshot("shopping")],
      ["JSON", async () => importSelectedData(incoming, options)],
    ] as const;
    beforeEach(() => {
      setCurrentUserId("user-1");
      localStorage.setItem("user:user-1:_migrated", "true");
      saveRoutines([routineA]);
      saveTodoLists([todoListFixture]);
      saveShoppingItems([{ ...regular, name: "もとの品名" }]);
      incoming.shoppingItems = [regular];
      mockFirestoreDocs.set(LATEST_PATH, incoming);
      mockFirestoreDocs.set(LATEST_PATH + "/syncSnapshots/shopping", {
        uploadedAt: 123,
        deviceId: "another",
        data: incoming,
      });
    });

    const localValues = () =>
      Object.fromEntries(
        Object.entries(localStorage).filter(([key]) =>
          key.startsWith("user:user-1:"),
        ),
      );

    describe.each([SETTINGS_UPDATED_EVENT, SHOPPING_UPDATED_EVENT])(
      "%sで利用者が切り替わる",
      (event) => {
        it.each(restoreFrom)(
          "%sで別利用者や共通キーに書き込まず、変更を戻す",
          async (name, restore) => {
            incoming.shoppingItems = [];
            const existing = JSON.stringify([{ ...regular, name: "利用者B" }]);
            localStorage.setItem("user:user-2:shopping-items", existing);
            const userData = () =>
              Object.fromEntries(
                Object.entries(localStorage).filter(
                  ([key]) => key !== "sync-status",
                ),
              );
            const before = userData();
            const switchUser = () => setCurrentUserId("user-2");
            window.addEventListener(event, switchUser, { once: true });
            try {
              if (name === "最新データ") await restore();
              else await expect(restore()).rejects.toThrow();
              expect(getCurrentUserId()).toBe("user-2");
              expect(userData()).toEqual(before);
              expect(getSyncStatus().lastSyncTime).toBeNull();
            } finally {
              window.removeEventListener(event, switchUser);
            }
          },
        );
      },
    );

    describe.each(["shopping-items", "daily-routines"])(
      "%s だけ容量不足の場合",
      (key) => {
        it.each(restoreFrom)(
          "%sで他の機能や更新時刻も変えない",
          async (_, restore) => {
            const target = "user:user-1:" + key;
            const before = localValues();
            const original = Storage.prototype.setItem;
            const spy = jest
              .spyOn(Storage.prototype, "setItem")
              .mockImplementation(function (this: Storage, key, value) {
                if (key === target)
                  throw new DOMException("full", "QuotaExceededError");
                original.call(this, key, value);
              });
            try {
              await expect(restore()).rejects.toThrow();
              expect(spy).toHaveBeenCalledWith(target, expect.any(String));
              expect(localValues()).toEqual(before);
            } finally {
              spy.mockRestore();
            }
          },
        );
      },
    );
  });

  it("ログイン前に保存したルーティンをアップロードすると、ユーザー別のキーに移したうえで最新データと履歴の両方に書く", async () => {
    // ログイン前（ユーザー ID 未設定）の保存。daily-routines は移行対象のキー
    saveRoutines([routineA]);

    await uploadToFirestore();

    expect(getCurrentUserId()).toBe("user-1");
    expect(localStorage.getItem("user:user-1:daily-routines")).not.toBeNull();
    expect(getRoutines()).toEqual([routineA]);
    const latest = mockFirestoreDocs.get(LATEST_PATH);
    expect(latest).toMatchObject({ routines: [routineA] });

    const snapshots = await getSyncSnapshots();
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]).toEqual({
      id: expect.any(String),
      uploadedAt: latest!.lastModified,
      deviceId: latest!.deviceId,
      dailyHistoryMonths: [],
    });
    const payloadPath = [...mockFirestoreDocs.keys()].find((path) =>
      path.includes("/payload/main"),
    );
    expect(mockFirestoreDocs.get(payloadPath!)?.data).toMatchObject({
      routines: [routineA],
    });
    expect(getSyncStatus()).toMatchObject({ isSyncing: false, error: null });
  });

  it("ローカルを書き換えた後に履歴を復元すると、アップロード時の内容に戻り変更ありの表示が消える", async () => {
    setCurrentUserId("user-1");
    saveRoutines([routineA]);
    saveTodoLists([todoListFixture]);
    await uploadToFirestore();
    expect(mockFirestoreDocs.get(LATEST_PATH)).toMatchObject({
      routines: [routineA],
      todoLists: [todoListFixture],
    });

    saveRoutines([routineB]);
    saveTodoLists([]);
    setSyncStatus({ hasLocalChanges: true, hasRemoteChanges: true });

    const [snapshot] = await getSyncSnapshots();
    await applySyncSnapshot(snapshot!.id);

    expect(getRoutines()).toEqual([routineA]);
    expect(getTodoLists()).toEqual([todoListFixture]);
    expect(getSyncStatus()).toMatchObject({
      isSyncing: false,
      hasLocalChanges: false,
      hasRemoteChanges: false,
      error: null,
    });
    // 復元は履歴を読むだけで、リモートの最新データや履歴は変えない
    expect((await getSyncSnapshots()).map(({ id }) => id)).toEqual([
      snapshot!.id,
    ]);
  });

  it("最新の履歴を削除すると、次のダウンロードでは 1 つ前のアップロード内容が復元される", async () => {
    saveRoutines([routineA]);
    await uploadToFirestore();
    const firstUploadedAt = mockFirestoreDocs.get(LATEST_PATH)!.lastModified;

    saveRoutines([routineB]);
    await uploadToFirestore();

    const snapshots = await getSyncSnapshots();
    expect(snapshots).toHaveLength(2);
    expect(snapshots.every((snapshot) => !("data" in snapshot))).toBe(true);

    await deleteSyncSnapshot(snapshots[0]!.id);
    expect(mockFirestoreDocs.get(LATEST_PATH)).toMatchObject({
      routines: [routineA],
      lastModified: firstUploadedAt,
    });

    saveRoutines([]);
    await downloadFromFirestore({ reload: false });

    expect(getRoutines()).toEqual([routineA]);
    expect(getLocalDataUpdatedAt()).toBe(firstUploadedAt);
  });

  it("唯一の履歴を削除すると最新データも消え、ダウンロードは失敗してローカルは変わらない", async () => {
    saveRoutines([routineA]);
    await uploadToFirestore();
    const [snapshot] = await getSyncSnapshots();

    await deleteSyncSnapshot(snapshot!.id);

    expect(mockFirestoreDocs.size).toBe(0);
    await expect(
      downloadFromFirestore({ reload: false }),
    ).rejects.toMatchObject({ code: "download-failed" });
    expect(getRoutines()).toEqual([routineA]);
    expect(getSyncStatus().isSyncing).toBe(false);
  });

  it.each([
    ["アップロードの前の内容", true],
    ["文書なし", false],
  ])(
    "アップロードの直後に購読が古い内容（%s）を返しても、ダウンロードで端末の内容は戻らない",
    async (_label, hasOldContent) => {
      if (hasOldContent) {
        saveRoutines([routineB]);
        await uploadToFirestore();
      }
      mockStaleDocs.set(LATEST_PATH, mockFirestoreDocs.get(LATEST_PATH));
      saveRoutines([routineA]);
      await uploadToFirestore();

      await downloadFromFirestore({ reload: false });

      expect(getRoutines()).toEqual([routineA]);
    },
  );

  it("アップロードの確定に失敗したら、最新データも履歴も書かれない", async () => {
    saveRoutines([routineA]);
    mockBeforeCommit.mockRejectedValueOnce(new Error("denied"));

    await expect(uploadToFirestore()).rejects.toMatchObject({
      code: "upload-failed",
    });

    expect(mockFirestoreDocs.size).toBe(0);
  });

  it("書き込みの前に中止されていたら、中止の理由で失敗し、何も書かない", async () => {
    const controller = new AbortController();
    const reason = new Error("時間切れ");
    controller.abort(reason);

    await expect(
      saveUploadWithSnapshot(
        "user-1",
        { routines: [], lastModified: 1, deviceId: "device" } as never,
        controller.signal,
      ),
    ).rejects.toBe(reason);

    expect(mockFirestoreDocs.size).toBe(0);
  });

  const countSnapshots = () =>
    [...mockFirestoreDocs.keys()].filter((path) =>
      /syncSnapshots\/[^/]+$/.test(path),
    ).length;

  it("整理に失敗して増えた履歴は、何回かの整理で 5 件に戻る", async () => {
    for (let index = 0; index < 12; index++) {
      mockFirestoreDocs.set(`users/user-1/syncSnapshots/old-${index}`, {
        uploadedAt: index,
        deviceId: "device",
      });
    }

    await uploadToFirestore();
    await waitFor(() => expect(countSnapshots()).toBe(8));
    // 画面用の一覧には上限を付けない
    await expect(getSyncSnapshots()).resolves.toHaveLength(8);
    await uploadToFirestore();
    await waitFor(() => expect(countSnapshots()).toBe(5));

    const uploadedAts = (await getSyncSnapshots()).map((s) => s.uploadedAt);
    expect(uploadedAts.slice(2)).toEqual([11, 10, 9]);
  });

  it("6 回アップロードすると、履歴は新しい 5 件だけが新しい順に残る", async () => {
    for (let index = 1; index <= 6; index++) {
      saveRoutines([{ ...routineA, title: `朝活 ${index}` }]);
      await uploadToFirestore();
    }

    await waitFor(() => expect(countSnapshots()).toBe(5));
    const snapshots = await getSyncSnapshots();
    expect(snapshots).toHaveLength(5);
    expect(snapshots.every((snapshot) => !("data" in snapshot))).toBe(true);
    // 本文は payload 経由の復元で確認（一覧はメタのみ）
    saveRoutines([]);
    await applySyncSnapshot(snapshots[0]!.id);
    expect(getRoutines()[0]?.title).toBe("朝活 6");
  });

  it("存在しない履歴の復元は snapshot-apply-failed になり、ローカルは変わらない", async () => {
    saveRoutines([routineA]);
    await uploadToFirestore();
    saveRoutines([routineB]);

    await expect(applySyncSnapshot("missing")).rejects.toMatchObject({
      code: "snapshot-apply-failed",
    });
    expect(getRoutines()).toEqual([routineB]);
    expect(getSyncStatus()).toMatchObject({
      isSyncing: false,
      error: expect.any(String),
    });
  });

  it("削除の確定の前に別の端末が更新したら、同期データも履歴も変えずに失敗する", async () => {
    saveRoutines([routineA]);
    await uploadToFirestore();
    const [latest] = await getSyncSnapshots();
    const newer = { lastModified: Date.now() + 1000 };
    mockBeforeCommit.mockImplementationOnce(async () => {
      mockFirestoreDocs.set(LATEST_PATH, newer);
    });

    await expect(deleteSyncSnapshot(latest!.id)).rejects.toMatchObject({
      code: "snapshot-delete-failed",
    });

    expect(mockFirestoreDocs.get(LATEST_PATH)).toBe(newer);
    await expect(getSyncSnapshots()).resolves.toHaveLength(1);
  });

  it("確定に失敗した削除は、何も変えず、やり直すと終わる", async () => {
    saveRoutines([routineA]);
    await uploadToFirestore();
    const [latest] = await getSyncSnapshots();
    const before = new Map(mockFirestoreDocs);
    mockBeforeCommit.mockRejectedValueOnce(new Error("unavailable"));

    await expect(deleteSyncSnapshot(latest!.id)).rejects.toBeDefined();
    expect(mockFirestoreDocs).toEqual(before);

    await deleteSyncSnapshot(latest!.id);
    expect(mockFirestoreDocs.size).toBe(0);
  });

  describe("dailyHistory 月別サブコレクション（#147）", () => {
    const historyEntry = (date: string) => ({
      date,
      completedRoutineIds: ["r1"],
      routineSnapshots: [],
    });

    it("複数月の dailyHistory をアップロード→ダウンロード→履歴適用で欠落なく往復でき、不要な旧月を削除する", async () => {
      saveRoutines([routineA]);
      saveMonthlyHistory({
        "2026-10-01": historyEntry("2026-10-01"),
        "2026-12-01": historyEntry("2026-12-01"),
      });
      await uploadToFirestore();

      const latest = mockFirestoreDocs.get(LATEST_PATH);
      expect(latest?.dailyHistory).toBeUndefined();
      expect(latest?.dailyHistoryMonths).toEqual(["2026-10", "2026-12"]);
      expect(
        mockFirestoreDocs.get(`${LATEST_PATH}/dailyHistory/2026-10`),
      ).toEqual({ entries: { "2026-10-01": historyEntry("2026-10-01") } });

      // 2026-10 を外して再アップロードすると users/{uid}/dailyHistory/2026-10 が消える
      saveMonthlyHistory({
        "2026-12-01": historyEntry("2026-12-01"),
      });
      await uploadToFirestore();
      expect(mockFirestoreDocs.get(LATEST_PATH)?.dailyHistoryMonths).toEqual([
        "2026-12",
      ]);
      expect(
        mockFirestoreDocs.has(`${LATEST_PATH}/dailyHistory/2026-10`),
      ).toBe(false);

      // 空の新端末相当でダウンロードすると 2026-12 が復元される
      localStorage.clear();
      setCurrentUserId("user-1");
      await downloadFromFirestore({ reload: false });
      expect(getMonthlyHistory()).toEqual({
        "2026-12-01": historyEntry("2026-12-01"),
      });

      // 最新履歴を削除して旧履歴（2026-10, 2026-12）を昇格させ、不要な新月があれば消える
      const [newest, older] = await getSyncSnapshots();
      await deleteSyncSnapshot(newest!.id);
      expect(mockFirestoreDocs.get(LATEST_PATH)?.dailyHistoryMonths).toEqual([
        "2026-10",
        "2026-12",
      ]);
      expect(
        mockFirestoreDocs.has(`${LATEST_PATH}/syncSnapshots/${newest!.id}/dailyHistory/2026-12`),
      ).toBe(false);

      // 残った最新履歴も削除すると users/{uid} と月別文書が全削除される
      await deleteSyncSnapshot(older!.id);
      expect(mockFirestoreDocs.has(LATEST_PATH)).toBe(false);
      expect(
        mockFirestoreDocs.has(`${LATEST_PATH}/dailyHistory/2026-10`),
      ).toBe(false);
      expect(
        mockFirestoreDocs.has(`${LATEST_PATH}/dailyHistory/2026-12`),
      ).toBe(false);
    });

    it("readSnapshot は payload/main のトップレベル dailyHistoryMonths を優先し、invalid で親にフォールバックしない", async () => {
      const snapId = "snap-priority";
      mockFirestoreDocs.set(`${LATEST_PATH}/syncSnapshots/${snapId}`, {
        id: snapId,
        uploadedAt: 100,
        deviceId: "d1",
        dailyHistoryMonths: ["2026-12"],
      });
      mockFirestoreDocs.set(
        `${LATEST_PATH}/syncSnapshots/${snapId}/payload/main`,
        {
          data: { routines: [routineA] },
          dailyHistoryMonths: ["2026-10"],
        },
      );
      mockFirestoreDocs.set(
        `${LATEST_PATH}/syncSnapshots/${snapId}/dailyHistory/2026-10`,
        { entries: { "2026-10-05": historyEntry("2026-10-05") } },
      );

      const ok = await readSnapshot("user-1", snapId);
      expect(ok?.dailyHistoryMonths).toEqual(["2026-10"]);
      expect(ok?.data.dailyHistory).toEqual({
        "2026-10-05": historyEntry("2026-10-05"),
      });

      // payload/main が invalid なら親メタの valid へフォールバックせず例外
      mockFirestoreDocs.set(
        `${LATEST_PATH}/syncSnapshots/${snapId}/payload/main`,
        {
          data: { routines: [routineA] },
          dailyHistoryMonths: "broken",
        },
      );
      await expect(readSnapshot("user-1", snapId)).rejects.toMatchObject({
        code: "daily-history-invalid",
      });
    });

    it("readSnapshot は data.dailyHistoryMonths のみにある場合は旧形式扱い、[] は {}、monthSnap.empty は undefined（ローカル保持）、一部欠損はエラー", async () => {
      // agentApi 由来: トップレベルに無く data 配下だけにある
      mockFirestoreDocs.set(`${LATEST_PATH}/syncSnapshots/agent-cold`, {
        id: "agent-cold",
        uploadedAt: 100,
        deviceId: "api",
        data: { routines: [routineA], dailyHistoryMonths: ["2026-12"] },
      });
      const agentSnap = await readSnapshot("user-1", "agent-cold");
      expect(agentSnap?.data.dailyHistory).toBeUndefined();

      // 空配列 [] -> {}
      mockFirestoreDocs.set(`${LATEST_PATH}/syncSnapshots/empty-months`, {
        id: "empty-months",
        uploadedAt: 101,
        deviceId: "d1",
        dailyHistoryMonths: [],
        data: { routines: [routineA] },
      });
      expect(
        (await readSnapshot("user-1", "empty-months"))?.data.dailyHistory,
      ).toEqual({});

      // monthSnap.empty -> undefined（apply 時にローカルの dailyHistory を消さない）
      setCurrentUserId("user-1");
      saveMonthlyHistory({ "2026-11-01": historyEntry("2026-11-01") });
      mockFirestoreDocs.set(`${LATEST_PATH}/syncSnapshots/missing-all`, {
        id: "missing-all",
        uploadedAt: 102,
        deviceId: "api",
        dailyHistoryMonths: ["2026-12"],
        data: { routines: [routineB] },
      });
      const missingAll = await readSnapshot("user-1", "missing-all");
      expect(missingAll?.data.dailyHistory).toBeUndefined();
      await applySyncSnapshot("missing-all");
      expect(getMonthlyHistory()).toEqual({
        "2026-11-01": historyEntry("2026-11-01"),
      });

      // 一部欠損 -> daily-history-incomplete
      mockFirestoreDocs.set(`${LATEST_PATH}/syncSnapshots/partial-missing`, {
        id: "partial-missing",
        uploadedAt: 103,
        deviceId: "d1",
        dailyHistoryMonths: ["2026-10", "2026-12"],
        data: { routines: [routineA] },
      });
      mockFirestoreDocs.set(
        `${LATEST_PATH}/syncSnapshots/partial-missing/dailyHistory/2026-10`,
        { entries: { "2026-10-01": historyEntry("2026-10-01") } },
      );
      await expect(
        readSnapshot("user-1", "partial-missing"),
      ).rejects.toMatchObject({ code: "daily-history-incomplete" });
    });

    it("deleteSnapshotAndPromoteNext: 日時不一致でも target 月文書を削除し、undefined 昇格では既存 latestMonths を維持する", async () => {
      mockFirestoreDocs.set(LATEST_PATH, {
        lastModified: 999,
        deviceId: "other",
        dailyHistoryMonths: ["2026-12"],
      });
      mockFirestoreDocs.set(`${LATEST_PATH}/dailyHistory/2026-12`, {
        entries: { "2026-12-01": historyEntry("2026-12-01") },
      });
      mockFirestoreDocs.set(`${LATEST_PATH}/syncSnapshots/target-1`, {
        id: "target-1",
        uploadedAt: 100,
        deviceId: "d1",
        dailyHistoryMonths: ["2026-10"],
      });
      mockFirestoreDocs.set(
        `${LATEST_PATH}/syncSnapshots/target-1/dailyHistory/2026-10`,
        { entries: { "2026-10-01": historyEntry("2026-10-01") } },
      );

      await deleteSnapshotAndPromoteNext(
        "user-1",
        {
          id: "target-1",
          uploadedAt: 100,
          deviceId: "d1",
          dailyHistoryMonths: ["2026-10"],
        },
        null,
        AbortSignal.timeout(5_000),
      );
      // 日時不一致なので users/{uid} は残るが target 本体と target 月文書は削除される
      expect(mockFirestoreDocs.get(LATEST_PATH)?.lastModified).toBe(999);
      expect(
        mockFirestoreDocs.has(`${LATEST_PATH}/syncSnapshots/target-1`),
      ).toBe(false);
      expect(
        mockFirestoreDocs.has(
          `${LATEST_PATH}/syncSnapshots/target-1/dailyHistory/2026-10`,
        ),
      ).toBe(false);

      // next.data.dailyHistory === undefined の昇格では既存 latestMonths と月文書を維持
      mockFirestoreDocs.set(`${LATEST_PATH}/syncSnapshots/target-2`, {
        id: "target-2",
        uploadedAt: 999,
        deviceId: "d1",
      });
      await deleteSnapshotAndPromoteNext(
        "user-1",
        { id: "target-2", uploadedAt: 999, deviceId: "d1" },
        {
          id: "next-1",
          uploadedAt: 500,
          deviceId: "api",
          data: { routines: [routineA] } as never,
        },
        AbortSignal.timeout(5_000),
      );
      expect(mockFirestoreDocs.get(LATEST_PATH)?.dailyHistoryMonths).toEqual([
        "2026-12",
      ]);
      expect(
        mockFirestoreDocs.has(`${LATEST_PATH}/dailyHistory/2026-12`),
      ).toBe(true);

      // 旧形式削除（dailyHistoryMonths undefined）でも例外にならない
      mockFirestoreDocs.set(`${LATEST_PATH}/syncSnapshots/legacy`, {
        id: "legacy",
        uploadedAt: 1,
        deviceId: "d1",
      });
      await expect(
        deleteSnapshot("user-1", "legacy"),
      ).resolves.toBeUndefined();
      expect(mockFirestoreDocs.has(`${LATEST_PATH}/syncSnapshots/legacy`)).toBe(
        false,
      );
    });

    it("最新以外の deleteSyncSnapshot と pruneSyncSnapshots が対象スナップショットの月別 dailyHistory も削除する", async () => {
      saveRoutines([routineA]);
      saveMonthlyHistory({ "2026-10-01": historyEntry("2026-10-01") });
      await uploadToFirestore();
      await uploadToFirestore();
      const [, older] = await getSyncSnapshots();
      expect(
        mockFirestoreDocs.has(
          `${LATEST_PATH}/syncSnapshots/${older!.id}/dailyHistory/2026-10`,
        ),
      ).toBe(true);

      await deleteSyncSnapshot(older!.id);
      expect(
        mockFirestoreDocs.has(`${LATEST_PATH}/syncSnapshots/${older!.id}`),
      ).toBe(false);
      expect(
        mockFirestoreDocs.has(
          `${LATEST_PATH}/syncSnapshots/${older!.id}/dailyHistory/2026-10`,
        ),
      ).toBe(false);

      // 最大 5 件を超えるまで積んで pruneSyncSnapshots が古い月別文書を消すことを確認
      for (let i = 0; i < 6; i += 1) {
        await uploadToFirestore();
      }
      const remaining = await getSyncSnapshots();
      await waitFor(() => {
        const monthDocs = [...mockFirestoreDocs.keys()].filter((p) =>
          /\/syncSnapshots\/[^/]+\/dailyHistory\//.test(p),
        );
        expect(monthDocs.length).toBeLessThanOrEqual(5);
      });
      expect(remaining.length).toBeLessThanOrEqual(5);
    });

    it("旧形式 users/{uid} へ undefined 昇格しても dailyHistoryMonths: [] で親の dailyHistory を消さない", async () => {
      const legacyHistory = { "2026-09-01": historyEntry("2026-09-01") };
      mockFirestoreDocs.set(LATEST_PATH, {
        lastModified: 777,
        deviceId: "legacy-dev",
        dailyHistory: legacyHistory,
      });
      mockFirestoreDocs.set(`${LATEST_PATH}/syncSnapshots/top`, {
        id: "top",
        uploadedAt: 777,
        deviceId: "legacy-dev",
      });

      await deleteSnapshotAndPromoteNext(
        "user-1",
        { id: "top", uploadedAt: 777, deviceId: "legacy-dev" },
        {
          id: "next-api",
          uploadedAt: 600,
          deviceId: "api",
          data: {
            routines: [routineA],
            dailyHistoryMonths: ["2026-12"],
          } as never,
        },
        AbortSignal.timeout(5_000),
      );
      const updated = mockFirestoreDocs.get(LATEST_PATH);
      expect(updated?.dailyHistoryMonths).toBeUndefined();
      expect(updated?.dailyHistory).toEqual(legacyHistory);
    });
  });
});
