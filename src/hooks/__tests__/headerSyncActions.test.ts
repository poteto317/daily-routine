import {
  headerSyncDeps,
  mockDownloadFromFirestore,
  mockUploadToFirestore,
  setupHeaderHooksMocks,
} from "./header-hooks.test-setup";
import {
  runHeaderDownload,
  runHeaderUpload,
} from "@/hooks/headerSyncActions";

describe("headerSyncActions", () => {
  beforeEach(() => {
    setupHeaderHooksMocks();
  });

  it("sync中はアップロードもダウンロードも skipped を返す", async () => {
    await expect(runHeaderUpload(true, headerSyncDeps)).resolves.toBe("skipped");
    await expect(runHeaderDownload(true, headerSyncDeps)).resolves.toBe(
      "skipped",
    );
    expect(mockUploadToFirestore).not.toHaveBeenCalled();
    expect(mockDownloadFromFirestore).not.toHaveBeenCalled();
  });

  it("アップロード成功時はuploadedを返す", async () => {
    mockUploadToFirestore.mockResolvedValue(undefined);

    await expect(runHeaderUpload(false, headerSyncDeps)).resolves.toBe(
      "uploaded",
    );
    expect(headerSyncDeps.uploadToFirestore).toBe(mockUploadToFirestore);
    expect(mockUploadToFirestore).toHaveBeenCalledWith({
      warnOnLargePayload: true,
    });
  });

  it("upload-cancelled のときは cancelled を返し failed にしない", async () => {
    mockUploadToFirestore.mockRejectedValue(
      Object.assign(new Error("cancelled"), { code: "upload-cancelled" }),
    );

    await expect(runHeaderUpload(false, headerSyncDeps)).resolves.toBe(
      "cancelled",
    );
    expect(headerSyncDeps.isSyncUploadCancelledError).toBe(
      headerSyncDeps.isSyncUploadCancelledError,
    );
  });

  it("ダウンロード成功時はdownloadedを返す", async () => {
    mockDownloadFromFirestore.mockResolvedValue(undefined);

    await expect(runHeaderDownload(false, headerSyncDeps)).resolves.toBe(
      "downloaded",
    );
    expect(headerSyncDeps.downloadFromFirestore).toBe(mockDownloadFromFirestore);
    expect(mockDownloadFromFirestore).toHaveBeenCalledWith({ reload: false });
  });

  it("同期処理失敗時はfailedを返す", async () => {
    mockUploadToFirestore.mockRejectedValue(new Error("sync error"));

    await expect(runHeaderUpload(false, headerSyncDeps)).resolves.toBe("failed");
  });
});
