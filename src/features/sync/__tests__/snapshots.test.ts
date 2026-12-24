import { waitFor } from "@testing-library/react";
import {
  mockDeleteDoc,
  mockGetDoc,
  mockGetDocs,
  mockSetDoc,
  setupSyncTestEnvironment,
} from "./sync.test.utils";
import {
  applySyncSnapshot,
  deleteSyncSnapshot,
  getSyncSnapshots,
  uploadToFirestore,
} from "../sync";
import { pruneSyncSnapshots } from "../sync/snapshots";
import * as routineStorage from "@/features/routine/storage";
import * as todoListsStorage from "@/features/todo-lists/storage";
import * as workoutTrackerStorage from "@/features/workout-tracker/storage";
import * as presetStorage from "@/features/preset/storage";
import {
  createSyncSnapshotFixture,
  createSyncPayloadFixture,
  routineFixture,
  todoCategoryFixture,
  todoListFixture,
} from "./sync.test.fixtures";
import {
  createExistingSyncSnapshotDocFixture,
  createSyncSnapshotDocsResultFixture,
  createTodoSyncSnapshotFixture,
} from "./syncSnapshot.test.fixtures";

describe("sync snapshots", () => {
  beforeEach(() => {
    setupSyncTestEnvironment();
    (routineStorage.getRoutines as jest.Mock).mockReturnValue([]);
    (routineStorage.getDailyProgress as jest.Mock).mockReturnValue(null);
    (routineStorage.getMonthlyHistory as jest.Mock).mockReturnValue({});
    (todoListsStorage.getTodoLists as jest.Mock).mockReturnValue([]);
    (todoListsStorage.getTodoCategories as jest.Mock).mockReturnValue([]);
  });

  describe("pruneSyncSnapshots", () => {
    const existing = (uploadedAts: Record<string, number>) =>
      mockGetDocs.mockResolvedValue(
        createSyncSnapshotDocsResultFixture(
          Object.entries(uploadedAts)
            .sort(([, left], [, right]) => right - left)
            .map(([id, uploadedAt]) =>
              createSyncSnapshotFixture({ id, uploadedAt }),
            ),
        ) as never,
      );
    /** 親文書の削除だけを、履歴の ID で返す */
    const deletedIds = () =>
      mockDeleteDoc.mock.calls
        .map(([ref]) => ref as unknown as { id: string; path: string })
        .filter(({ path }) => !path.endsWith("/payload/main"))
        .map(({ id }) => id);
    let warn: jest.SpyInstance;

    beforeEach(() => {
      warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    });
    afterEach(() => warn.mockRestore());

    it("5 件を超えた分を、古い方からまとめて消す", async () => {
      existing({ new: 9, s5: 5, s4: 4, s3: 3, s2: 2, s1: 1, s0: 0 });

      await pruneSyncSnapshots("user-1", "new");

      expect(deletedIds()).toEqual(["s1", "s0"]);
      // 履歴ごとのバッチは並行して進むため、同じ履歴内の順番だけを検証する。
      const paths = mockDeleteDoc.mock.calls.map(([ref]) => ref.path);
      for (const id of ["s1", "s0"]) {
        const parent = "users/user-1/syncSnapshots/" + id;
        expect(
          paths.filter(
            (path) => path === parent || path.startsWith(parent + "/"),
          ),
        ).toEqual([parent + "/payload/main", parent]);
      }
    });

    it("5 件以下なら消さない", async () => {
      existing({ new: 9, s4: 4, s3: 3, s2: 2, s1: 1 });

      await pruneSyncSnapshots("user-1", "new");

      expect(mockDeleteDoc).not.toHaveBeenCalled();
    });

    it("今回の履歴は、日時が最も古くても残す", async () => {
      existing({ s5: 5, s4: 4, s3: 3, s2: 2, s1: 1, new: 0 });

      await pruneSyncSnapshots("user-1", "new");

      expect(deletedIds()).toEqual(["s1"]);
    });

    it("一覧の取得に失敗しても拒否しない", async () => {
      mockGetDocs.mockRejectedValue(new Error("offline"));

      await expect(
        pruneSyncSnapshots("user-1", "new"),
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalled();
    });

    it("一部の削除に失敗しても、残りを消して拒否しない", async () => {
      existing({ new: 9, s5: 5, s4: 4, s3: 3, s2: 2, s1: 1, s0: 0 });
      mockDeleteDoc.mockRejectedValueOnce(new Error("denied") as never);

      await expect(
        pruneSyncSnapshots("user-1", "new"),
      ).resolves.toBeUndefined();
      expect(deletedIds()).toContain("s0");
      expect(warn).toHaveBeenCalled();
    });
  });

  it("upload 時に snapshot を積み、最大数を超えた古い履歴を削除する", async () => {
    mockGetDocs.mockResolvedValue(
      createSyncSnapshotDocsResultFixture(
        Array.from({ length: 5 }, (_, index) =>
          createSyncSnapshotFixture({
            id: `snapshot-${index + 1}`,
            uploadedAt: 10 - index,
          }),
        ),
      ) as never,
    );

    await uploadToFirestore();

    await waitFor(() =>
      expect(mockDeleteDoc).toHaveBeenCalledWith({
        id: "snapshot-5",
        path: "users/user-1/syncSnapshots/snapshot-5",
      }),
    );
    // users/{uid} + 履歴メタ + payload/main
    expect(mockSetDoc).toHaveBeenCalledTimes(3);
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "users/user-1/syncSnapshots/generated-snapshot-id",
      }),
      expect.objectContaining({
        id: "generated-snapshot-id",
        uploadedAt: expect.any(Number),
        deviceId: expect.any(String),
        data: expect.objectContaining({ todoLists: [], todoCategories: [] }),
      }),
    );
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "users/user-1/syncSnapshots/generated-snapshot-id/payload/main",
      }),
      expect.objectContaining({
        data: expect.objectContaining({ todoLists: [], todoCategories: [] }),
      }),
    );
  });

  it("snapshot 一覧を新しい順でメタのみ取得する", async () => {
    mockGetDocs.mockResolvedValue(
      createSyncSnapshotDocsResultFixture([
        createSyncSnapshotFixture({
          id: "snapshot-2",
          uploadedAt: 2,
          deviceId: "device-2",
          data: createSyncPayloadFixture({
            todoCategories: [todoCategoryFixture],
          }),
        }),
        createSyncSnapshotFixture({
          id: "snapshot-1",
          uploadedAt: 1,
        }),
      ]) as never,
    );

    await expect(getSyncSnapshots()).resolves.toEqual([
      {
        id: "snapshot-2",
        uploadedAt: 2,
        deviceId: "device-2",
      },
      {
        id: "snapshot-1",
        uploadedAt: 1,
        deviceId: expect.any(String),
      },
    ]);
  });

  it("snapshot を適用するとローカルへ保存する", async () => {
    mockGetDoc.mockResolvedValue(
      createExistingSyncSnapshotDocFixture({
        id: "snapshot-1",
        uploadedAt: 1,
        data: createSyncPayloadFixture({
          routines: [routineFixture],
          todoLists: [todoListFixture],
          todoCategories: [todoCategoryFixture],
        }),
      }) as never,
    );

    await applySyncSnapshot("snapshot-1");

    expect(routineStorage.saveRoutines).toHaveBeenCalledWith([routineFixture]);
    expect(todoListsStorage.saveTodoLists).toHaveBeenCalledWith([
      todoListFixture,
    ]);
    expect(todoListsStorage.saveTodoCategories).toHaveBeenCalledWith([
      todoCategoryFixture,
    ]);
  });

  it("snapshot に含まれない項目のローカルデータを保持する（ダウンロードと同じ扱い）", async () => {
    // 機能追加前に作成された古いsnapshotには新機能のフィールドが存在しない。
    // 「空」ではなく「情報がない」とみなし、ダウンロード時と同様に
    // ローカルの値を維持する。
    const localWorkouts = { "2026-02-12": [{ id: "w1", title: "腕立て" }] };
    const localPresets = [{ id: "p1", name: "朝ルーティン" }];
    (
      workoutTrackerStorage.getWorkoutRecordHistory as jest.Mock
    ).mockReturnValue(localWorkouts);
    (presetStorage.getPresets as jest.Mock).mockReturnValue(localPresets);

    mockGetDoc.mockResolvedValue(
      createExistingSyncSnapshotDocFixture({
        id: "snapshot-1",
        uploadedAt: 1,
        // 新機能のフィールドを持たない古いsnapshotを模す
        data: {
          routines: [routineFixture],
        } as never,
      }) as never,
    );

    await applySyncSnapshot("snapshot-1");

    expect(routineStorage.saveRoutines).toHaveBeenCalledWith([routineFixture]);
    expect(workoutTrackerStorage.saveWorkoutRecordHistory).toHaveBeenCalledWith(
      localWorkouts,
    );
    expect(presetStorage.savePresets).toHaveBeenCalledWith(localPresets);
  });

  it("最新 snapshot を削除した場合は次の履歴を最新として更新する", async () => {
    mockGetDocs.mockResolvedValue(
      createSyncSnapshotDocsResultFixture([
        createTodoSyncSnapshotFixture(
          {
            id: "snapshot-latest",
            uploadedAt: 20,
            deviceId: "device-2",
          },
          {
            todoLists: [{ ...todoListFixture, id: "latest", title: "latest" }],
            todoCategories: [
              {
                ...todoCategoryFixture,
                id: "todo-cat-latest",
                name: "latest-category",
              },
            ],
          },
        ),
        createTodoSyncSnapshotFixture(
          {
            id: "snapshot-next",
            uploadedAt: 10,
            deviceId: "device-1",
          },
          {
            todoLists: [{ ...todoListFixture, id: "next", title: "next" }],
            todoCategories: [
              {
                ...todoCategoryFixture,
                id: "todo-cat-next",
                name: "next-category",
              },
            ],
          },
        ),
      ]) as never,
    );

    const nextPayload = createSyncPayloadFixture({
      todoLists: [{ ...todoListFixture, id: "next", title: "next" }],
      todoCategories: [
        {
          ...todoCategoryFixture,
          id: "todo-cat-next",
          name: "next-category",
        },
      ],
    });
    // 削除前の readSnapshot: 親に旧形式 data（payload 無し）
    mockGetDoc.mockImplementation((ref: { path: string }) => {
      if (String(ref.path).includes("/payload/")) {
        return Promise.resolve({
          exists: () => false,
          data: () => undefined,
        }) as never;
      }
      if (ref.path === "users/user-1") {
        return Promise.resolve({
          exists: () => true,
          data: () => ({ lastModified: 20 }),
        }) as never;
      }
      return Promise.resolve({
        exists: () => true,
        id: "snapshot-next",
        data: () => ({
          uploadedAt: 10,
          deviceId: "device-1",
          data: nextPayload,
        }),
      }) as never;
    });

    await deleteSyncSnapshot("snapshot-latest");

    expect(mockSetDoc).toHaveBeenCalledWith(
      { id: "user-1", path: "users/user-1" },
      expect.objectContaining({
        lastModified: 10,
        deviceId: "device-1",
        todoLists: [expect.objectContaining({ id: "next" })],
        todoCategories: [expect.objectContaining({ id: "todo-cat-next" })],
      }),
    );
    expect(mockDeleteDoc.mock.calls.map(([ref]) => ref.path)).toEqual([
      "users/user-1/syncSnapshots/snapshot-latest/payload/main",
      "users/user-1/syncSnapshots/snapshot-latest",
    ]);
    const setDocOrder = mockSetDoc.mock.invocationCallOrder[0]!;
    const deleteOrder = mockDeleteDoc.mock.invocationCallOrder[0]!;
    expect(setDocOrder).toBeLessThan(deleteOrder);
  });

  it("昇格先の本文が読めないときは削除しない", async () => {
    mockGetDocs.mockResolvedValue(
      createSyncSnapshotDocsResultFixture([
        createSyncSnapshotFixture({ id: "snapshot-latest", uploadedAt: 20 }),
        createSyncSnapshotFixture({ id: "snapshot-next", uploadedAt: 10 }),
      ]) as never,
    );
    mockGetDoc.mockResolvedValue({
      exists: () => true,
      id: "snapshot-next",
      data: () => ({ uploadedAt: 10, deviceId: "device-1" }),
    } as never);

    await expect(deleteSyncSnapshot("snapshot-latest")).rejects.toMatchObject({
      code: "snapshot-delete-failed",
    });
    expect(mockDeleteDoc).not.toHaveBeenCalled();
  });
});
