jest.mock("@/hooks/headerSyncReload", () => ({
  reloadAfterDownload: jest.fn(),
}));

import {
  mockExistingSyncDocument,
  mockGetDoc,
  mockGetDocs,
  mockGetSignedInUser,
  mockMissingSyncDocument,
  mockRunTransaction,
  setupSyncTestEnvironment,
} from "./sync.test.utils";
import { downloadFromFirestore } from "../sync";
import { expectUploadEcho } from "../sync/pendingUploadEcho";
import {
  getSyncStatus,
  setSyncStatus,
  subscribeSyncStatus,
} from "../sync/statusStore";
import { SYNC_TIMEOUT_MS } from "../sync/constants";
import { getSyncedContentHash } from "../sync/syncedContentHash";
import * as syncedContentHashModule from "../sync/syncedContentHash";
import { reloadAfterDownload } from "@/hooks/headerSyncReload";
import * as storageCore from "@/lib/storage/core";
import * as journalStorage from "@/features/journal/storage";
import * as presetStorage from "@/features/preset/storage";
import { getCurrentUserId } from "@/lib/storage/core";
import * as routineStorage from "@/features/routine/storage";
import * as settingsStorage from "@/features/settings/storage";
import * as workoutTrackerStorage from "@/features/workout-tracker/storage";
import {
  createSyncDataFixture,
  routineFixture,
  todoCategoryFixture,
  todoListFixture,
} from "./sync.test.fixtures";
import { expectSyncPayloadSavedToLocal } from "./syncStorage.test.utils";

describe("sync download", () => {
  beforeEach(setupSyncTestEnvironment);

  it("downloadFromFirestoreが指定された同期対象をすべてローカルへ復元する", async () => {
    const remoteData = createSyncDataFixture({
      routines: [routineFixture],
      dailyProgress: {
        date: "2026-02-12",
        completedRoutineIds: ["r1"],
        lastResetTime: "2026-02-12T00:00:00.000Z",
      },
      dailyHistory: {
        "2026-02-12": {
          date: "2026-02-12",
          completedRoutineIds: ["r1"],
          routineSnapshots: [],
        },
      },
      pomodoroHistory: {
        "2026-02-12": { date: "2026-02-12", completedPomodoros: 3 },
      },
      budgetData: {
        expenses: {
          "2026-02": [
            {
              id: "e1",
              date: "2026-02-12",
              amount: 1200,
              createdAt: "2026-02-12T00:00:00.000Z",
            },
          ],
        },
      },
      budgetCategories: [
        { id: "cat-1", name: "食料品", createdAt: "2026-02-01T00:00:00.000Z" },
      ],
      todoLists: [todoListFixture],
      todoCategories: [todoCategoryFixture],
      deviceId: "device-1",
      lastModified: Date.now(),
    });

    mockExistingSyncDocument(remoteData);
    await downloadFromFirestore({ reload: false });

    expectSyncPayloadSavedToLocal(remoteData);
  });

  it("downloadFromFirestoreはリモートに存在しない項目のローカルデータを保持する", async () => {
    // リモートに項目が存在しないのは、その機能を知らない古いバージョンの端末が
    // アップロードした場合がある。空の既定値で上書きするとローカルデータを
    // 消してしまうため、欠損時はローカルの値を維持する。
    const localWorkouts = {
      "2026-02-12": [{ id: "w1", title: "腕立て" }],
    };
    const localPresets = [{ id: "p1", name: "朝ルーティン" }];
    const localJournal = { "2026-02-12": [{ id: "j1", content: "メモ" }] };

    (
      workoutTrackerStorage.getWorkoutRecordHistory as jest.Mock
    ).mockReturnValue(localWorkouts);
    (presetStorage.getPresets as jest.Mock).mockReturnValue(localPresets);
    (journalStorage.getJournalHistory as jest.Mock).mockReturnValue(
      localJournal,
    );

    mockExistingSyncDocument({
      routines: [{ id: "r1", title: "朝活" }],
      dailyHistory: {
        "2026-02-12": {
          date: "2026-02-12",
          completedRoutineIds: ["r1"],
          routineSnapshots: [],
        },
      },
      settings: { theme: "auto" },
      deviceId: "device-1",
      lastModified: Date.now(),
    });

    await downloadFromFirestore({ reload: false });

    expect(routineStorage.saveDailyProgressForSync).not.toHaveBeenCalled();
    expect(workoutTrackerStorage.saveWorkoutRecordHistory).toHaveBeenCalledWith(
      localWorkouts,
    );
    expect(presetStorage.savePresets).toHaveBeenCalledWith(localPresets);
    expect(journalStorage.saveJournalHistory).toHaveBeenCalledWith(
      localJournal,
    );
  });

  it("dailyProgressがnullでもローカルの当日の完了状況を消さない", async () => {
    // 他フィールドと異なり、dailyProgressのnullは「ユーザーが全削除した」ではなく
    // 「その日まだ何も完了していない」を意味する（getDailyProgressは記録が無いとき
    // nullを返す）。これを尊重して上書きすると、他端末で記録済みの当日の完了状況を
    // 消してしまうため、null/undefinedのどちらもローカルを維持する。
    mockExistingSyncDocument({
      routines: [],
      dailyProgress: null,
      deviceId: "device-1",
      lastModified: Date.now(),
    });

    await downloadFromFirestore({ reload: false });

    expect(routineStorage.saveDailyProgressForSync).not.toHaveBeenCalled();
  });

  it("downloadFromFirestoreはリモートが明示的に空の項目はそのまま反映する", async () => {
    // ユーザーが全削除した結果としての空配列/空オブジェクトは尊重する。
    (
      workoutTrackerStorage.getWorkoutRecordHistory as jest.Mock
    ).mockReturnValue({ "2026-02-12": [{ id: "w1" }] });
    (presetStorage.getPresets as jest.Mock).mockReturnValue([{ id: "p1" }]);

    mockExistingSyncDocument({
      routines: [],
      workoutRecordHistory: {},
      presets: [],
      deviceId: "device-1",
      lastModified: Date.now(),
    });

    await downloadFromFirestore({ reload: false });

    expect(workoutTrackerStorage.saveWorkoutRecordHistory).toHaveBeenCalledWith(
      {},
    );
    expect(presetStorage.savePresets).toHaveBeenCalledWith([]);
  });

  it("downloadFromFirestoreはリモートデータが存在しない場合に失敗する", async () => {
    mockMissingSyncDocument();

    await expect(
      downloadFromFirestore({ reload: false }),
    ).rejects.toMatchObject({
      code: "download-failed",
    });

    expect(routineStorage.saveRoutines).not.toHaveBeenCalled();
    expect(routineStorage.saveMonthlyHistory).not.toHaveBeenCalled();
    expect(settingsStorage.saveSettings).not.toHaveBeenCalled();
  });

  it("ダウンロード成功後に isSyncing: false・hasRemoteChanges: false のステータスを設定する", async () => {
    const remoteData = {
      routines: [],
      deviceId: "device-1",
      lastModified: Date.now(),
    };
    mockExistingSyncDocument(remoteData);

    await downloadFromFirestore({ reload: false });

    expect(getSyncStatus()).toMatchObject({
      isSyncing: false,
      hasRemoteChanges: false,
      hasLocalChanges: false,
      error: null,
    });
  });

  it("ダウンロード成功後にコンテンツハッシュがユーザースコープ付きで保存される", async () => {
    const remoteData = {
      routines: [],
      deviceId: "device-1",
      lastModified: Date.now(),
    };
    mockExistingSyncDocument(remoteData);

    await downloadFromFirestore({ reload: false });
    // performDownloadOperation 内で setCurrentUserId("user-1") が呼ばれているため取得可能
    expect(getSyncedContentHash()).not.toBeNull();
  });

  it("saveSyncedContentHash が setLocalDataUpdatedAt より前に呼ばれる", async () => {
    const callOrder: string[] = [];
    const hashSpy = jest
      .spyOn(syncedContentHashModule, "saveSyncedContentHash")
      .mockImplementation(() => {
        callOrder.push("hash");
      });
    const tsSpy = jest
      .spyOn(storageCore, "setLocalDataUpdatedAt")
      .mockImplementation(() => {
        callOrder.push("timestamp");
      });

    mockExistingSyncDocument({
      routines: [],
      deviceId: "device-1",
      lastModified: Date.now(),
    });

    try {
      await downloadFromFirestore({ reload: false });
    } finally {
      hashSpy.mockRestore();
      tsSpy.mockRestore();
    }

    expect(callOrder.indexOf("hash")).toBeLessThan(
      callOrder.indexOf("timestamp"),
    );
  });

  it("ダウンロード前に migrateToUserStorage が呼ばれる", async () => {
    mockExistingSyncDocument({
      routines: [],
      deviceId: "device-1",
      lastModified: Date.now(),
    });

    await downloadFromFirestore({ reload: false });

    // migrateToUserStorage が呼ばれると user:uid:_migrated フラグが設定される
    expect(localStorage.getItem("user:user-1:_migrated")).toBe("true");
  });

  it("setLocalDataUpdatedAt に extractTimestamp 済みの number が渡される", async () => {
    const lastModifiedStr = "2026-01-01T00:00:00.000Z";
    const expectedMs = Date.parse(lastModifiedStr);

    mockExistingSyncDocument({
      routines: [],
      deviceId: "device-1",
      lastModified: lastModifiedStr,
    });

    await downloadFromFirestore({ reload: false });

    // setLocalDataUpdatedAt が extractTimestamp 済みの number で呼ばれることを
    // localStorage への書き込み副作用で確認（文字列のまま渡ると NaN になる）
    const stored = localStorage.getItem(
      storageCore.getUserScopedKey("local-data-updated-at"),
    );
    expect(stored).toBe(String(expectedMs));
  });

  it("ダウンロード成功後に localLastModified と remoteLastModified をリモートのタイムスタンプで設定する", async () => {
    const lastModified = 1700000000000;
    const remoteData = {
      routines: [],
      deviceId: "device-1",
      lastModified,
    };
    mockExistingSyncDocument(remoteData);

    await downloadFromFirestore({ reload: false });

    expect(getSyncStatus()).toMatchObject({
      localLastModified: lastModified,
      remoteLastModified: lastModified,
    });
  });

  it("リモートのタイムスタンプが 0 の場合は localLastModified / remoteLastModified を null にする", async () => {
    const remoteData = {
      routines: [],
      deviceId: "device-1",
      lastModified: 0,
    };
    mockExistingSyncDocument(remoteData);

    await downloadFromFirestore({ reload: false });

    expect(getSyncStatus()).toMatchObject({
      localLastModified: null,
      remoteLastModified: null,
    });
  });

  it("ダウンロードで同期状態のストアへの通知は開始時と完了時の 2 回だけ", async () => {
    const remoteData = {
      routines: [],
      deviceId: "device-1",
      lastModified: Date.now(),
    };
    mockExistingSyncDocument(remoteData);

    const handler = jest.fn();
    const unsubscribe = subscribeSyncStatus(handler);

    try {
      await downloadFromFirestore({ reload: false });

      // isSyncing: true の設定（開始時）と isSyncing: false の設定（完了時）の 2 回のみ
      expect(handler).toHaveBeenCalledTimes(2);
    } finally {
      unsubscribe();
    }
  });

  it("Firebase操作がタイムアウトした場合に isSyncing を false にリセットする", async () => {
    jest.useFakeTimers();
    try {
      // 永遠に解決しない Promise を返す
      mockGetSignedInUser.mockReturnValue(new Promise(() => {}));

      const promise = downloadFromFirestore({ reload: false });
      jest.advanceTimersByTime(SYNC_TIMEOUT_MS + 100);

      await expect(promise).rejects.toMatchObject({ code: "download-failed" });
      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        error: expect.stringContaining("タイムアウト"),
      });
    } finally {
      jest.useRealTimers();
    }
  });

  describe("購読に届いていないアップロードがあるとき", () => {
    const docOf = (lastModified: number, routines: unknown[]) =>
      ({
        exists: () => true,
        data: () => ({ routines, lastModified }),
      }) as never;

    it("古い内容が返ったら読み直し、新しい内容だけを保存する", async () => {
      expectUploadEcho("user-1", 200);
      mockGetDoc
        .mockResolvedValueOnce(docOf(100, []))
        .mockResolvedValueOnce(docOf(200, [routineFixture]));

      await downloadFromFirestore({ reload: false });

      expect(routineStorage.saveRoutines).toHaveBeenCalledTimes(1);
      expect(routineStorage.saveRoutines).toHaveBeenCalledWith([
        routineFixture,
      ]);
      expect(getSyncStatus().remoteLastModified).toBe(200);
    });

    it.each([
      ["控えが無い", () => {}],
      ["同じ内容が返った", () => expectUploadEcho("user-1", 100)],
      ["控えが別のユーザーのもの", () => expectUploadEcho("user-2", 200)],
    ])("%sなら、読み取りは 1 回のまま", async (_label, arrange) => {
      arrange();
      mockGetDoc.mockResolvedValue(docOf(100, []));

      await downloadFromFirestore({ reload: false });

      expect(mockGetDoc).toHaveBeenCalledTimes(1);
      expect(mockRunTransaction).not.toHaveBeenCalled();
    });

    it("読み直しに失敗したら、古い内容を保存せずに失敗する", async () => {
      expectUploadEcho("user-1", 200);
      mockGetDoc
        .mockResolvedValueOnce(docOf(100, []))
        .mockRejectedValueOnce(new Error("SDK message"));

      await expect(downloadFromFirestore()).rejects.toMatchObject({
        code: "download-failed",
        message: "ダウンロードに失敗しました",
      });

      expect(routineStorage.saveRoutines).not.toHaveBeenCalled();
    });

    it("読み直しの間に別のユーザーに切り替わったら、保存せずに失敗する", async () => {
      expectUploadEcho("user-1", 200);
      mockGetDoc
        .mockResolvedValueOnce(docOf(100, []))
        .mockImplementationOnce(async () => {
          storageCore.setCurrentUserId("user-2");
          return docOf(200, []);
        });

      await expect(downloadFromFirestore()).rejects.toMatchObject({
        code: "download-failed",
      });

      expect(routineStorage.saveRoutines).not.toHaveBeenCalled();
    });

    it("読み直しが時間切れの後に終わっても、端末のデータを変えない", async () => {
      jest.useFakeTimers();
      try {
        expectUploadEcho("user-1", 200);
        let respond!: (value: never) => void;
        mockGetDoc
          .mockResolvedValueOnce(docOf(100, []))
          .mockReturnValueOnce(new Promise((resolve) => (respond = resolve)));

        const promise = downloadFromFirestore();
        const failure = expect(promise).rejects.toMatchObject({
          message: "同期がタイムアウトしました",
        });
        await jest.advanceTimersByTimeAsync(SYNC_TIMEOUT_MS + 100);
        await failure;
        respond(docOf(200, []));
        await jest.advanceTimersByTimeAsync(0);

        expect(routineStorage.saveRoutines).not.toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    });
  });

  it("送信待ちの自分の内容が返ったら、同期済みにせず失敗する", async () => {
    mockGetDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ routines: [], lastModified: Date.now() }),
      metadata: { hasPendingWrites: true },
    } as never);
    const before = JSON.stringify(getSyncStatus().lastSyncTime);

    await expect(downloadFromFirestore()).rejects.toMatchObject({
      code: "download-failed",
    });

    expect(routineStorage.saveRoutines).not.toHaveBeenCalled();
    expect(JSON.stringify(getSyncStatus().lastSyncTime)).toBe(before);
    expect(localStorage.getItem("user:user-1:synced-content-hash")).toBeNull();
  });

  it.each(["ログインの確認", "データの取得"])(
    "%s が時間切れの後に終わっても、端末のデータとユーザーの設定を変えない",
    async (stage) => {
      jest.useFakeTimers();
      try {
        mockExistingSyncDocument({ routines: [], lastModified: Date.now() });
        let respond!: () => void;
        const target =
          stage === "ログインの確認" ? mockGetSignedInUser : mockGetDoc;
        const value =
          stage === "ログインの確認"
            ? { uid: "user-1" }
            : { exists: () => true, data: () => ({ routines: [] }) };
        target.mockReturnValue(
          new Promise((resolve) => {
            respond = () => resolve(value as never);
          }) as never,
        );

        const settled = downloadFromFirestore().catch((e: unknown) => e);
        await jest.advanceTimersByTimeAsync(SYNC_TIMEOUT_MS);
        await settled;
        const before = JSON.stringify({ ...localStorage });
        const userId = getCurrentUserId();
        respond();
        await jest.runAllTimersAsync();

        expect(routineStorage.saveRoutines).not.toHaveBeenCalled();
        expect(JSON.stringify({ ...localStorage })).toBe(before);
        expect(getCurrentUserId()).toBe(userId);
      } finally {
        jest.useRealTimers();
      }
    },
  );

  describe("ダウンロードの後の再読み込み", () => {
    // 2 回呼ぶ誤りも捕まえるため、呼ばれたかはすべて回数（0 回を含む）で確かめる
    const mockReload = reloadAfterDownload as jest.MockedFunction<
      typeof reloadAfterDownload
    >;
    const mockRemoteDocument = () =>
      mockExistingSyncDocument({
        routines: [],
        deviceId: "device-1",
        lastModified: Date.now(),
      });

    it("引数なしで成功すると、再読み込みを 1 回呼ぶ", async () => {
      mockRemoteDocument();

      await downloadFromFirestore();

      expect(mockReload).toHaveBeenCalledTimes(1);
    });

    it("reload を書かない {} で成功すると、再読み込みを 1 回呼ぶ", async () => {
      mockRemoteDocument();

      await downloadFromFirestore({});

      expect(mockReload).toHaveBeenCalledTimes(1);
    });

    it("再読み込みを呼ぶ時点で、同期中が解け、前のエラーが消えている", async () => {
      // テストの準備でステータスは既定値（同期中でない・エラーなし）に戻るので、
      // 前もって同期中・前のエラーありにして、時点の確認が偶然に通らないようにする
      setSyncStatus({ isSyncing: true, error: "前のエラー" });
      mockRemoteDocument();
      let statusAtReload: ReturnType<typeof getSyncStatus> | undefined;
      // モックの中で expect すると、失敗が download の catch に捕まって別の失敗に化けるので、控えるだけにする。
      // clearAllMocks は実装を戻さないので、後のテストに残らないよう Once にする
      mockReload.mockImplementationOnce(() => {
        statusAtReload = getSyncStatus();
      });

      await downloadFromFirestore();

      expect(mockReload).toHaveBeenCalledTimes(1);
      expect(statusAtReload).toMatchObject({ isSyncing: false, error: null });
    });

    it("{ reload: false } で成功すると、再読み込みを呼ばない", async () => {
      mockRemoteDocument();

      await downloadFromFirestore({ reload: false });

      expect(mockReload).toHaveBeenCalledTimes(0);
    });

    it("{ reload: true } で成功すると、再読み込みを 1 回呼ぶ", async () => {
      mockRemoteDocument();

      await downloadFromFirestore({ reload: true });

      expect(mockReload).toHaveBeenCalledTimes(1);
    });

    it("リモートにデータが無いと、再読み込みを呼ばずに失敗する", async () => {
      mockMissingSyncDocument();

      await expect(downloadFromFirestore()).rejects.toMatchObject({
        code: "download-failed",
      });

      expect(mockReload).toHaveBeenCalledTimes(0);
    });

    it("タイムアウトすると、再読み込みを呼ばずに失敗する", async () => {
      jest.useFakeTimers();
      try {
        mockGetSignedInUser.mockReturnValue(new Promise(() => {}));

        const promise = downloadFromFirestore();
        jest.advanceTimersByTime(SYNC_TIMEOUT_MS + 100);

        await expect(promise).rejects.toMatchObject({
          code: "download-failed",
        });
        expect(mockReload).toHaveBeenCalledTimes(0);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe("dailyHistory 月別サブコレクション復元（#147）", () => {
    it("dailyHistoryMonths が有効な配列なら月別ドキュメントを取得して復元する", async () => {
      mockExistingSyncDocument({
        ...createSyncDataFixture({ lastModified: 200 }),
        dailyHistory: undefined,
        dailyHistoryMonths: ["2026-10", "2026-12"],
      });
      mockGetDocs.mockResolvedValueOnce({
        docs: [
          {
            id: "2026-10",
            data: () => ({
              entries: {
                "2026-10-01": {
                  date: "2026-10-01",
                  completedRoutineIds: ["r1"],
                  routineSnapshots: [],
                },
              },
            }),
          },
          {
            id: "2026-12",
            data: () => ({
              entries: {
                "2026-12-01": {
                  date: "2026-12-01",
                  completedRoutineIds: ["r2"],
                  routineSnapshots: [],
                },
              },
            }),
          },
        ],
      } as never);

      await downloadFromFirestore({ reload: false });
      expect(routineStorage.saveMonthlyHistory).toHaveBeenCalledWith({
        "2026-10-01": {
          date: "2026-10-01",
          completedRoutineIds: ["r1"],
          routineSnapshots: [],
        },
        "2026-12-01": {
          date: "2026-12-01",
          completedRoutineIds: ["r2"],
          routineSnapshots: [],
        },
      });
    });

    it("dailyHistoryMonths が空配列なら getDocs を呼ばず {} で復元する", async () => {
      mockExistingSyncDocument({
        ...createSyncDataFixture({ lastModified: 200 }),
        dailyHistory: undefined,
        dailyHistoryMonths: [],
      });
      await downloadFromFirestore({ reload: false });
      expect(mockGetDocs).not.toHaveBeenCalled();
      expect(routineStorage.saveMonthlyHistory).toHaveBeenCalledWith({});
    });

    it("dailyHistoryMonths が不正値なら保存せず失敗する", async () => {
      mockExistingSyncDocument({
        ...createSyncDataFixture({ lastModified: 200 }),
        dailyHistoryMonths: "broken",
      });
      await expect(
        downloadFromFirestore({ reload: false }),
      ).rejects.toMatchObject({ code: "download-failed" });
      expect(routineStorage.saveMonthlyHistory).not.toHaveBeenCalled();
    });

    it("月別ドキュメントが一部欠損していれば保存せず失敗する", async () => {
      mockExistingSyncDocument({
        ...createSyncDataFixture({ lastModified: 200 }),
        dailyHistory: undefined,
        dailyHistoryMonths: ["2026-10", "2026-12"],
      });
      mockGetDocs.mockResolvedValueOnce({
        docs: [
          {
            id: "2026-10",
            data: () => ({ entries: {} }),
          },
        ],
      } as never);
      await expect(
        downloadFromFirestore({ reload: false }),
      ).rejects.toMatchObject({ code: "download-failed" });
      expect(routineStorage.saveMonthlyHistory).not.toHaveBeenCalled();
    });

    it("月別ドキュメントに hasPendingWrites があれば保存せず失敗する", async () => {
      mockExistingSyncDocument({
        ...createSyncDataFixture({ lastModified: 200 }),
        dailyHistory: undefined,
        dailyHistoryMonths: ["2026-10"],
      });
      mockGetDocs.mockResolvedValueOnce({
        docs: [
          {
            id: "2026-10",
            metadata: { hasPendingWrites: true },
            data: () => ({ entries: {} }),
          },
        ],
      } as never);
      await expect(
        downloadFromFirestore({ reload: false }),
      ).rejects.toMatchObject({ code: "download-failed" });
      expect(routineStorage.saveMonthlyHistory).not.toHaveBeenCalled();
    });

    it("月別ドキュメント取得中にタイムアウトした場合は保存せず失敗する", async () => {
      jest.useFakeTimers();
      try {
        mockExistingSyncDocument({
          ...createSyncDataFixture({ lastModified: 200 }),
          dailyHistory: undefined,
          dailyHistoryMonths: ["2026-10"],
        });
        let resolveDocs!: (v: unknown) => void;
        mockGetDocs.mockReturnValueOnce(
          new Promise((resolve) => {
            resolveDocs = resolve;
          }) as never,
        );
        const promise = downloadFromFirestore({ reload: false });
        for (let i = 0; i < 6; i += 1) {
          await Promise.resolve();
        }
        expect(mockGetDocs).toHaveBeenCalledTimes(1);
        jest.advanceTimersByTime(SYNC_TIMEOUT_MS + 100);
        resolveDocs({
          docs: [{ id: "2026-10", data: () => ({ entries: {} }) }],
        });
        await expect(promise).rejects.toMatchObject({
          code: "download-failed",
        });
        expect(routineStorage.saveMonthlyHistory).not.toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    });

    it("月別ドキュメント取得中にユーザーが切り替わった場合は保存せず失敗する", async () => {
      mockExistingSyncDocument({
        ...createSyncDataFixture({ lastModified: 200 }),
        dailyHistory: undefined,
        dailyHistoryMonths: ["2026-10"],
      });
      mockGetDocs.mockImplementationOnce(
        (async () => {
          storageCore.setCurrentUserId("user-2");
          return {
            docs: [{ id: "2026-10", data: () => ({ entries: {} }) }],
          };
        }) as never,
      );
      await expect(
        downloadFromFirestore({ reload: false }),
      ).rejects.toMatchObject({ code: "download-failed" });
      expect(routineStorage.saveMonthlyHistory).not.toHaveBeenCalled();
    });
  });
});
