import {
  mockGetDocs,
  mockGetSignedInUser,
  mockRunTransaction,
  mockSetDoc,
  mockWriteBatch,
  setupSyncTestEnvironment,
} from "./sync.test.utils";
import { uploadToFirestore } from "../sync";
import { isUploadEchoMissing } from "../sync/pendingUploadEcho";
import { getSyncStatus } from "../sync/statusStore";
import { SYNC_TIMEOUT_MS, SYNC_UPLOAD_WARN_BYTES } from "../sync/constants";
import { getSyncedContentHash } from "../sync/syncedContentHash";
import * as syncedContentHashModule from "../sync/syncedContentHash";
import * as storageCore from "@/lib/storage/core";
import { createUploadSyncPayloadFixture } from "./sync.upload.fixtures";
import { seedSyncStorageReadMocks } from "./syncStorage.test.utils";

const uploadStorageData = createUploadSyncPayloadFixture();

// uploadStorageDataはSyncPayloadの全フィールドを含むfixtureのため、スプレッドで
// 展開することで新しいフィールドが追加された際も自動的に検証対象へ含まれる
// （手書きのフィールド列挙は、今回todoCategoriesが同期対象から漏れていた原因と
// 同じ形の見落としを再発させるため避ける）。
const { dailyHistory: uploadDailyHistory, ...uploadBasePayload } =
  uploadStorageData;

const expectLatestUserDocumentUploaded = (): void => {
  expect(mockSetDoc).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({ path: "users/user-1", id: "user-1" }),
    expect.objectContaining({
      ...uploadBasePayload,
      dailyHistoryMonths: ["2026-02"],
      deviceId: expect.any(String),
      lastModified: expect.any(Number),
      updatedAt: "server-timestamp",
    }),
  );
  expect(mockSetDoc).toHaveBeenCalledWith(
    expect.objectContaining({
      path: "users/user-1/dailyHistory/2026-02",
    }),
    { entries: uploadDailyHistory },
  );
};

const expectSnapshotDocumentUploaded = (): void => {
  expect(mockSetDoc).toHaveBeenCalledWith(
    expect.objectContaining({
      path: "users/user-1/syncSnapshots/generated-snapshot-id",
      id: "generated-snapshot-id",
    }),
    expect.objectContaining({
      id: "generated-snapshot-id",
      uploadedAt: expect.any(Number),
      deviceId: expect.any(String),
      data: expect.objectContaining({
        ...uploadBasePayload,
      }),
      dailyHistoryMonths: ["2026-02"],
      updatedAt: "server-timestamp",
    }),
  );
  expect(mockSetDoc).toHaveBeenCalledWith(
    expect.objectContaining({
      path: "users/user-1/syncSnapshots/generated-snapshot-id/payload/main",
    }),
    expect.objectContaining({
      data: expect.objectContaining({
        ...uploadBasePayload,
      }),
      dailyHistoryMonths: ["2026-02"],
    }),
  );
  expect(mockSetDoc).toHaveBeenCalledWith(
    expect.objectContaining({
      path: "users/user-1/syncSnapshots/generated-snapshot-id/dailyHistory/2026-02",
    }),
    { entries: uploadDailyHistory },
  );
};

describe("sync upload", () => {
  beforeEach(setupSyncTestEnvironment);

  it("uploadToFirestoreが指定された同期対象をすべてFirestoreへ送信する", async () => {
    seedSyncStorageReadMocks(uploadStorageData);

    await uploadToFirestore();

    expect(mockSetDoc).toHaveBeenCalledTimes(5);
    expectLatestUserDocumentUploaded();
    expectSnapshotDocumentUploaded();

    expect(
      localStorage.getItem(
        storageCore.getUserScopedKey("local-data-updated-at"),
      ),
    ).not.toBeNull();
    expect(getSyncStatus()).toMatchObject({
      isSyncing: false,
      hasRemoteChanges: false,
      hasLocalChanges: false,
      error: null,
    });
  });

  it("最新の同期データと履歴・月別 dailyHistory の 5 文書を、待ち行列に入らない 1 回の書き込みで確定する", async () => {
    await uploadToFirestore();

    expect(mockSetDoc.mock.calls.map(([ref]) => ref.path)).toEqual([
      "users/user-1",
      "users/user-1/dailyHistory/2026-02",
      "users/user-1/syncSnapshots/generated-snapshot-id",
      "users/user-1/syncSnapshots/generated-snapshot-id/payload/main",
      "users/user-1/syncSnapshots/generated-snapshot-id/dailyHistory/2026-02",
    ]);
    expect(mockRunTransaction).toHaveBeenCalledTimes(1);
    expect(mockRunTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.any(Function),
      { maxAttempts: 1 },
    );
    expect(mockWriteBatch).not.toHaveBeenCalled();
  });

  it.each([
    ["deadline-exceeded", "同期がタイムアウトしました"],
    ["unavailable", "アップロードに失敗しました"],
    ["auth/network-request-failed", "アップロードに失敗しました"],
    ["permission-denied", "SDK message"],
  ])("%s で失敗したら「%s」と表示する", async (code, message) => {
    mockRunTransaction.mockRejectedValueOnce(
      Object.assign(new Error("SDK message"), { code }),
    );

    await expect(uploadToFirestore()).rejects.toMatchObject({
      code: "upload-failed",
      message,
    });

    expect(getSyncStatus()).toMatchObject({ isSyncing: false, error: message });
    expect(mockGetDocs).not.toHaveBeenCalled();
  });

  it("書き込む内容を組み立てる前に時間切れになったら、確定しない", async () => {
    jest.useFakeTimers();
    try {
      const build = mockRunTransaction.getMockImplementation()!;
      let start!: () => void;
      mockRunTransaction.mockImplementationOnce(async (...args) => {
        await new Promise<void>((resolve) => (start = resolve));
        return build(...args);
      });

      const promise = uploadToFirestore();
      const failure = expect(promise).rejects.toMatchObject({
        code: "upload-failed",
      });
      await jest.advanceTimersByTimeAsync(SYNC_TIMEOUT_MS + 100);
      await failure;
      start();
      await jest.advanceTimersByTimeAsync(0);

      expect(mockSetDoc).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("書き込みを始める前に、購読に届くのを待つアップロードとして控える", async () => {
    let missingDuringWrite: boolean | undefined;
    mockSetDoc.mockImplementationOnce(async () => {
      missingDuringWrite = isUploadEchoMissing("user-1", 0);
    });

    await uploadToFirestore();

    expect(missingDuringWrite).toBe(true);
    expect(
      isUploadEchoMissing("user-1", getSyncStatus().remoteLastModified!),
    ).toBe(false);
  });

  it("履歴の一覧の応答を待たずに完了する", async () => {
    mockGetDocs.mockReturnValue(new Promise(() => {}));

    await uploadToFirestore();

    expect(mockGetDocs).toHaveBeenCalledTimes(1);
    expect(getSyncStatus()).toMatchObject({ isSyncing: false, error: null });
  });

  it("履歴の整理に失敗しても、成功のままにする", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    mockGetDocs.mockRejectedValue(new Error("offline"));

    await uploadToFirestore();
    await new Promise((resolve) => setTimeout(resolve));

    expect(warn).toHaveBeenCalled();
    expect(getSyncStatus()).toMatchObject({ isSyncing: false, error: null });
    warn.mockRestore();
  });

  it("書き込み中にユーザーが切り替わっても、アップロードしたユーザーの履歴だけを整理する", async () => {
    mockSetDoc.mockImplementationOnce(async () => {
      storageCore.setCurrentUserId("user-2");
      mockGetSignedInUser.mockResolvedValue({ uid: "user-2" } as never);
    });

    await uploadToFirestore();

    expect(mockGetDocs).toHaveBeenCalledTimes(1);
    expect(mockGetDocs).toHaveBeenCalledWith(
      expect.objectContaining({ path: "users/user-1/syncSnapshots" }),
    );
  });

  it("書き込みに失敗したら失敗とし、履歴の整理をしない", async () => {
    mockSetDoc.mockRejectedValue(new Error("denied"));

    await expect(uploadToFirestore()).rejects.toMatchObject({
      code: "upload-failed",
    });

    expect(getSyncStatus()).toMatchObject({
      isSyncing: false,
      error: expect.any(String),
    });
    expect(mockGetDocs).not.toHaveBeenCalled();
  });

  it("アップロード成功後に isSyncing: false・hasLocalChanges: false のステータスを設定する", async () => {
    await uploadToFirestore();

    expect(getSyncStatus()).toMatchObject({
      isSyncing: false,
      hasRemoteChanges: false,
      hasLocalChanges: false,
      error: null,
    });
  });

  it("warnOnLargePayload でキャンセルしたら setDoc せず upload-cancelled を再 throw する", async () => {
    seedSyncStorageReadMocks({
      ...uploadStorageData,
      routines: [
        {
          id: "huge",
          title: "x".repeat(SYNC_UPLOAD_WARN_BYTES),
          categoryId: "c1",
          estimatedMinutes: 1,
          order: 0,
        },
      ],
    } as never);
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);

    await expect(
      uploadToFirestore({ warnOnLargePayload: true }),
    ).rejects.toMatchObject({ code: "upload-cancelled" });

    expect(confirm).toHaveBeenCalled();
    expect(mockSetDoc).not.toHaveBeenCalled();
    expect(getSyncStatus()).toMatchObject({
      isSyncing: false,
      error: null,
    });
    confirm.mockRestore();
  });

  it("warnOnLargePayload で承認したら setDoc まで進む", async () => {
    seedSyncStorageReadMocks({
      ...uploadStorageData,
      routines: [
        {
          id: "huge",
          title: "x".repeat(SYNC_UPLOAD_WARN_BYTES),
          categoryId: "c1",
          estimatedMinutes: 1,
          order: 0,
        },
      ],
    } as never);
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);

    await uploadToFirestore({ warnOnLargePayload: true });

    expect(confirm).toHaveBeenCalled();
    expect(mockSetDoc).toHaveBeenCalled();
    expect(getSyncStatus()).toMatchObject({ isSyncing: false, error: null });
    confirm.mockRestore();
  });

  it("アップロード成功後にコンテンツハッシュがユーザースコープ付きで保存される", async () => {
    await uploadToFirestore();
    // performUploadOperation 内で setCurrentUserId("user-1") が呼ばれているため取得可能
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

    try {
      await uploadToFirestore();
    } finally {
      hashSpy.mockRestore();
      tsSpy.mockRestore();
    }

    expect(callOrder.indexOf("hash")).toBeLessThan(
      callOrder.indexOf("timestamp"),
    );
  });

  it("アップロード前に migrateToUserStorage が呼ばれる", async () => {
    await uploadToFirestore();
    // migrateToUserStorage が呼ばれると user:uid:_migrated フラグが設定される
    expect(localStorage.getItem("user:user-1:_migrated")).toBe("true");
  });

  it("Firebase操作がタイムアウトした場合に isSyncing を false にリセットする", async () => {
    jest.useFakeTimers();
    try {
      let resolveWrite: () => void = () => {};
      mockSetDoc.mockReturnValue(
        new Promise<void>((resolve) => (resolveWrite = resolve)),
      );

      const promise = uploadToFirestore();
      // prepare（auth）は完了させる
      await Promise.resolve();
      await Promise.resolve();
      jest.advanceTimersByTime(SYNC_TIMEOUT_MS + 100);

      await expect(promise).rejects.toMatchObject({ code: "upload-failed" });
      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        error: expect.stringContaining("タイムアウト"),
      });
      // 時間切れの後に書き込みが確定しても、履歴の整理はしない
      resolveWrite();
      await jest.advanceTimersByTimeAsync(0);
      expect(mockGetDocs).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});
