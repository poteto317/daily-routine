import {
  mockDeleteDoc,
  mockGetDoc,
  mockGetSignedInUser,
  mockGetDocs,
  mockRunTransaction,
  mockSetDoc,
  setupSyncTestEnvironment,
} from "./sync.test.utils";
import {
  applySyncSnapshot,
  deleteSyncSnapshot,
  getSyncSnapshots,
  getSyncStatus,
  isSnapshotTaskTimeout,
  uploadToFirestore,
} from "../sync";
import { setSyncStatus } from "../sync/statusStore";
import * as routineStorage from "@/features/routine/storage";
import { createSyncSnapshotFixture } from "./sync.test.fixtures";
import {
  createExistingSyncSnapshotDocFixture,
  createSyncSnapshotDocsResultFixture,
} from "./syncSnapshot.test.fixtures";
import texts from "../locales/ja.json";

/** 新しい順に並んだ snapshot-1 〜 snapshot-{count} の一覧を返すようにする */
const mockSnapshotList = (count: number) => {
  mockGetDocs.mockResolvedValue(
    createSyncSnapshotDocsResultFixture(
      Array.from({ length: count }, (_, index) =>
        createSyncSnapshotFixture({
          id: `snapshot-${index + 1}`,
          uploadedAt: 100 - index,
          deviceId: `device-${index + 1}`,
        }),
      ),
    ) as never,
  );
};

const mockLatestSyncData = (lastModified: number) => {
  mockGetDoc.mockResolvedValue({
    exists: () => true,
    data: () => ({ lastModified }),
  } as never);
};

const deletedPaths = () =>
  mockDeleteDoc.mock.calls.map(([ref]) => (ref as { path: string }).path);

/** 完了の後に待たずに行う履歴の整理を終わらせる */
const flushPrune = () => new Promise((resolve) => setTimeout(resolve));

describe("sync snapshots の境界と失敗時の扱い", () => {
  beforeEach(() => {
    setupSyncTestEnvironment();
    (routineStorage.getRoutines as jest.Mock).mockReturnValue([]);
    (routineStorage.getDailyProgress as jest.Mock).mockReturnValue(null);
    (routineStorage.getMonthlyHistory as jest.Mock).mockReturnValue({});
  });

  describe("アップロード時の古い履歴の削除（最大 5 件）", () => {
    it("既存が 4 件なら新しい 1 件を足しても 5 件以内なので削除しない", async () => {
      mockSnapshotList(4);

      await uploadToFirestore();

      await flushPrune();
      expect(mockDeleteDoc).not.toHaveBeenCalled();
    });

    it("既存が 6 件なら、新しい 4 件を残して 5 件目以降をすべて削除する", async () => {
      mockSnapshotList(6);

      await uploadToFirestore();

      await flushPrune();
      expect(deletedPaths().sort()).toEqual(
        [
          "users/user-1/syncSnapshots/snapshot-5/payload/main",
          "users/user-1/syncSnapshots/snapshot-5",
          "users/user-1/syncSnapshots/snapshot-6/payload/main",
          "users/user-1/syncSnapshots/snapshot-6",
        ].sort(),
      );
    });
  });

  describe("deleteSyncSnapshot", () => {
    it("一覧に無い ID なら何も削除せず、同期中の状態を解除する", async () => {
      mockSnapshotList(2);

      await deleteSyncSnapshot("missing");

      expect(mockDeleteDoc).not.toHaveBeenCalled();
      expect(mockSetDoc).not.toHaveBeenCalled();
      expect(getSyncStatus()).toMatchObject({ isSyncing: false, error: null });
    });

    it("最新以外を削除しても、最新の同期データは書き換えない", async () => {
      mockSnapshotList(3);

      await deleteSyncSnapshot("snapshot-2");

      expect(deletedPaths()).toEqual([
        "users/user-1/syncSnapshots/snapshot-2/payload/main",
        "users/user-1/syncSnapshots/snapshot-2",
      ]);
      expect(mockSetDoc).not.toHaveBeenCalled();
    });

    it("唯一の履歴を削除すると、最新の同期データ（users/{uid}）も削除する", async () => {
      mockSnapshotList(1);
      mockLatestSyncData(100);

      await deleteSyncSnapshot("snapshot-1");

      expect(deletedPaths()).toEqual([
        "users/user-1",
        "users/user-1/syncSnapshots/snapshot-1/payload/main",
        "users/user-1/syncSnapshots/snapshot-1",
      ]);
      expect(mockSetDoc).not.toHaveBeenCalled();
    });

    it("同期データが、消す履歴より新しい内容に変わっていたら、同期データに触らない", async () => {
      mockSnapshotList(1);
      mockLatestSyncData(101);

      await deleteSyncSnapshot("snapshot-1");

      expect(deletedPaths()).toEqual([
        "users/user-1/syncSnapshots/snapshot-1/payload/main",
        "users/user-1/syncSnapshots/snapshot-1",
      ]);
      expect(mockSetDoc).not.toHaveBeenCalled();
    });

    it("サーバーに届いていない履歴は、最新の判定に使わない", async () => {
      const list = createSyncSnapshotDocsResultFixture([
        createSyncSnapshotFixture({ id: "pending", uploadedAt: 200 }),
        createSyncSnapshotFixture({ id: "snapshot-1", uploadedAt: 100 }),
      ]);
      Object.assign(list.docs[0]!, { metadata: { hasPendingWrites: true } });
      mockGetDocs.mockResolvedValue(list as never);
      mockLatestSyncData(100);

      await deleteSyncSnapshot("snapshot-1");

      expect(deletedPaths()).toContain("users/user-1");
    });

    it("書き込みは再試行せず、1 回で決着させる", async () => {
      mockSnapshotList(2);

      await deleteSyncSnapshot("snapshot-2");

      expect(mockRunTransaction).toHaveBeenCalledWith(
        expect.anything(),
        expect.any(Function),
        { maxAttempts: 1 },
      );
    });

    it("削除に失敗したら snapshot-delete-failed を投げ、エラーを状態に残す", async () => {
      mockSnapshotList(2);
      mockDeleteDoc.mockRejectedValueOnce(new Error("Firestore unavailable"));

      await expect(deleteSyncSnapshot("snapshot-2")).rejects.toMatchObject({
        name: "FirebaseError",
        code: "snapshot-delete-failed",
        message: "データベース unavailable",
      });
      expect(mockDeleteDoc).toHaveBeenCalledTimes(1);
      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        error: "データベース unavailable",
      });
    });

    it("Error 以外の失敗は、アップロード失敗の定型文にする", async () => {
      mockGetDocs.mockRejectedValueOnce("offline");

      await expect(deleteSyncSnapshot("snapshot-1")).rejects.toMatchObject({
        code: "snapshot-delete-failed",
        message: texts.syncError.uploadFailed,
      });
    });
  });

  describe("getSyncSnapshots", () => {
    it("取得に失敗したら snapshot-list-failed を投げ、エラーを状態に残す", async () => {
      mockGetDocs.mockRejectedValueOnce("offline");

      await expect(getSyncSnapshots()).rejects.toMatchObject({
        name: "FirebaseError",
        code: "snapshot-list-failed",
        message: texts.syncError.downloadFailed,
      });
      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        error: texts.syncError.downloadFailed,
      });
    });
  });

  describe("applySyncSnapshot", () => {
    it("履歴が見つからなければローカルを変えずに snapshot-apply-failed を投げる", async () => {
      mockGetDoc.mockResolvedValue({ exists: () => false } as never);

      await expect(applySyncSnapshot("missing")).rejects.toMatchObject({
        name: "FirebaseError",
        code: "snapshot-apply-failed",
        message: texts.syncError.noRemoteData,
      });
      expect(routineStorage.saveRoutines).not.toHaveBeenCalled();
      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        error: texts.syncError.noRemoteData,
      });
    });

    it("適用に成功したら、ローカル・リモートの変更ありの表示を解除し、エラーが残らない", async () => {
      setSyncStatus({
        hasRemoteChanges: true,
        hasLocalChanges: true,
        error: "前回のエラー",
        lastSyncTime: null,
      });
      mockGetDoc.mockResolvedValue(
        createExistingSyncSnapshotDocFixture({ id: "snapshot-1" }) as never,
      );

      await applySyncSnapshot("snapshot-1");

      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        hasRemoteChanges: false,
        hasLocalChanges: false,
        error: null,
      });
      expect(getSyncStatus().lastSyncTime).toEqual(expect.any(Number));
    });
  });

  describe("応答が無いとき", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    /** 後から resolve できる応答にする */
    const deferred = <T>() => {
      let resolve!: (value: T) => void;
      const promise = new Promise<T>((r) => {
        resolve = r;
      });
      return { promise, resolve };
    };

    const expectTimeout = async (operation: Promise<unknown>) => {
      const settled = operation.catch((error: unknown) => error);
      await jest.advanceTimersByTimeAsync(29_999);
      expect(getSyncStatus().isSyncing).toBe(true);
      await jest.advanceTimersByTimeAsync(1);

      const error = await settled;
      expect(isSnapshotTaskTimeout(error)).toBe(true);
      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        error: texts.syncError.timeout,
      });
    };

    it.each([
      ["一覧", () => getSyncSnapshots()],
      ["復元", () => applySyncSnapshot("snapshot-1")],
      ["削除", () => deleteSyncSnapshot("snapshot-1")],
    ] as const)(
      "%sの認証待ちで時間切れなら読み込みを始めない",
      async (_, run) => {
        const auth = deferred<unknown>();
        mockGetSignedInUser.mockReturnValueOnce(auth.promise as never);
        await expectTimeout(run());
        expect(mockGetSignedInUser).toHaveBeenCalledTimes(1);
        auth.resolve({ uid: "user-1" });
        await jest.runAllTimersAsync();
        expect(mockGetDocs).not.toHaveBeenCalled();
        expect(mockGetDoc).not.toHaveBeenCalled();
        expect(mockRunTransaction).not.toHaveBeenCalled();
        expect(getSyncStatus().error).toBe(texts.syncError.timeout);
      },
    );

    it("一覧は 30 秒で同期中を解除する", async () => {
      mockGetDocs.mockReturnValue(new Promise(() => {}) as never);

      await expectTimeout(getSyncSnapshots());
    });

    it("適用は 30 秒で終わり、後から届いた履歴を端末に保存しない", async () => {
      const response = deferred<unknown>();
      mockGetDoc.mockReturnValue(response.promise as never);

      await expectTimeout(applySyncSnapshot("snapshot-1"));
      response.resolve(
        createExistingSyncSnapshotDocFixture({ id: "snapshot-1" }),
      );
      await jest.runAllTimersAsync();

      expect(routineStorage.saveRoutines).not.toHaveBeenCalled();
      expect(getSyncStatus().error).toBe(texts.syncError.timeout);
    });

    it("一覧の途中で時間切れになった削除は、書き込みを始めない", async () => {
      const response = deferred<unknown>();
      mockGetDocs.mockReturnValue(response.promise as never);

      await expectTimeout(deleteSyncSnapshot("snapshot-1"));
      response.resolve(
        createSyncSnapshotDocsResultFixture([
          createSyncSnapshotFixture({ id: "snapshot-1" }),
        ]),
      );
      await jest.runAllTimersAsync();

      expect(mockRunTransaction).not.toHaveBeenCalled();
    });

    it("同期データの読み取り中に時間切れになった削除は、確定しない", async () => {
      mockSnapshotList(1);
      const response = deferred<unknown>();
      mockGetDoc.mockReturnValue(response.promise as never);

      await expectTimeout(deleteSyncSnapshot("snapshot-1"));
      response.resolve({
        exists: () => true,
        data: () => ({ lastModified: 100 }),
      });
      await jest.runAllTimersAsync();

      expect(mockRunTransaction).toHaveBeenCalledTimes(1);
      expect(mockDeleteDoc).not.toHaveBeenCalled();
    });
  });

  it("時間切れ以外の失敗は、時間切れと判定しない", async () => {
    mockGetDocs.mockRejectedValueOnce(new Error("unavailable"));

    const error = await getSyncSnapshots().catch((e: unknown) => e);

    expect(isSnapshotTaskTimeout(error)).toBe(false);
  });
});
