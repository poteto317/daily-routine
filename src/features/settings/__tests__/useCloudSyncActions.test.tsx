import { act, renderHook } from "@testing-library/react";

jest.mock("@/features/sync", () => ({
  uploadToFirestore: jest.fn(),
  downloadFromFirestore: jest.fn(),
  isSyncUploadCancelledError: (error: unknown) =>
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "upload-cancelled",
}));

jest.mock("../state/cloudSyncActionsResult", () => ({
  createCloudSyncActionsResult: jest.fn(),
}));

import { downloadFromFirestore, uploadToFirestore } from "@/features/sync";
import { CLOUD_SYNC_MESSAGES } from "../helpers/cloudSync";
import { createCloudSyncActionsResult } from "../state/cloudSyncActionsResult";
import { useCloudSyncActions } from "../state/useCloudSyncActions";

describe("useCloudSyncActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(window, "confirm").mockReturnValue(true);
    jest.spyOn(window, "alert").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("upload 成功時に upload を実行して成功 alert を出し、失敗の alert を出さず、error も記録しない", async () => {
    const resultShape = {
      handleUploadToCloud: jest.fn(),
      handleDownloadFromCloud: jest.fn(),
      composed: true,
    };
    (createCloudSyncActionsResult as jest.Mock).mockReturnValue(resultShape);

    const { result } = renderHook(() => useCloudSyncActions());

    expect(result.current).toBe(resultShape);
    expect(createCloudSyncActionsResult).toHaveBeenCalledWith({
      handleUploadToCloud: expect.any(Function),
      handleDownloadFromCloud: expect.any(Function),
    });

    const builtHandleUploadToCloud = (createCloudSyncActionsResult as jest.Mock)
      .mock.calls[0][0].handleUploadToCloud as () => Promise<void>;

    await act(async () => {
      await builtHandleUploadToCloud();
    });

    expect(window.confirm).toHaveBeenCalledWith(
      CLOUD_SYNC_MESSAGES.confirmUpload,
    );
    expect(uploadToFirestore).toHaveBeenCalledWith({ warnOnLargePayload: true });
    expect(window.alert).toHaveBeenCalledWith(
      CLOUD_SYNC_MESSAGES.uploadSuccess,
    );
    expect(window.alert).not.toHaveBeenCalledWith(
      CLOUD_SYNC_MESSAGES.uploadError,
    );
    expect(console.error).not.toHaveBeenCalled();
  });

  it("upload-cancelled のときは成功も失敗も alert せず console.error もしない", async () => {
    const cancelled = Object.assign(new Error("cancelled"), {
      code: "upload-cancelled",
    });
    (uploadToFirestore as jest.Mock).mockRejectedValueOnce(cancelled);
    (createCloudSyncActionsResult as jest.Mock).mockReturnValue({
      handleUploadToCloud: jest.fn(),
      handleDownloadFromCloud: jest.fn(),
    });
    renderHook(() => useCloudSyncActions());

    const builtHandleUploadToCloud = (createCloudSyncActionsResult as jest.Mock)
      .mock.calls[0][0].handleUploadToCloud as () => Promise<void>;

    await act(async () => {
      await builtHandleUploadToCloud();
    });

    expect(window.alert).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });

  it("upload 失敗時に error を記録して失敗の alert を出し、成功の alert は出さない", async () => {
    const error = new Error("upload failed");
    (uploadToFirestore as jest.Mock).mockRejectedValueOnce(error);
    (createCloudSyncActionsResult as jest.Mock).mockReturnValue({
      handleUploadToCloud: jest.fn(),
      handleDownloadFromCloud: jest.fn(),
    });
    renderHook(() => useCloudSyncActions());

    const builtHandleUploadToCloud = (createCloudSyncActionsResult as jest.Mock)
      .mock.calls[0][0].handleUploadToCloud as () => Promise<void>;

    await act(async () => {
      await builtHandleUploadToCloud();
    });

    expect(uploadToFirestore).toHaveBeenCalledTimes(1);
    expect(window.alert).toHaveBeenCalledWith(CLOUD_SYNC_MESSAGES.uploadError);
    expect(window.alert).not.toHaveBeenCalledWith(
      CLOUD_SYNC_MESSAGES.uploadSuccess,
    );
    expect(console.error).toHaveBeenCalledWith(error);
  });

  it("confirm が false なら upload/download を中断する", async () => {
    (window.confirm as jest.Mock).mockReturnValue(false);
    (createCloudSyncActionsResult as jest.Mock).mockReturnValue({
      handleUploadToCloud: jest.fn(),
      handleDownloadFromCloud: jest.fn(),
    });
    renderHook(() => useCloudSyncActions());

    const builtActions = (createCloudSyncActionsResult as jest.Mock).mock
      .calls[0][0] as {
      handleUploadToCloud: () => Promise<void>;
      handleDownloadFromCloud: () => Promise<void>;
    };

    await act(async () => {
      await builtActions.handleUploadToCloud();
      await builtActions.handleDownloadFromCloud();
    });

    expect(uploadToFirestore).not.toHaveBeenCalled();
    expect(downloadFromFirestore).not.toHaveBeenCalled();
  });

  it("download 失敗時に error を記録して alert を出す", async () => {
    const error = new Error("download failed");
    (downloadFromFirestore as jest.Mock).mockRejectedValue(error);
    (createCloudSyncActionsResult as jest.Mock).mockReturnValue({
      handleUploadToCloud: jest.fn(),
      handleDownloadFromCloud: jest.fn(),
    });
    renderHook(() => useCloudSyncActions());

    const builtHandleDownloadFromCloud = (
      createCloudSyncActionsResult as jest.Mock
    ).mock.calls[0][0].handleDownloadFromCloud as () => Promise<void>;

    await act(async () => {
      await builtHandleDownloadFromCloud();
    });

    expect(window.confirm).toHaveBeenCalledWith(
      CLOUD_SYNC_MESSAGES.confirmDownload,
    );
    expect(downloadFromFirestore).toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(error);
    expect(window.alert).toHaveBeenCalledWith(
      CLOUD_SYNC_MESSAGES.downloadError,
    );
  });
});
