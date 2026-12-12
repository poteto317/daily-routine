import { act, renderHook } from "@testing-library/react";
import { setupHeaderHooksMocks, headerSyncDeps } from "./header-hooks.test-setup";
import { useHeaderSyncController } from "@/hooks/useHeaderSyncController";
import { getHeaderSyncFeedbackMessage } from "@/hooks/headerSyncMessages";

jest.mock("@/hooks/headerSyncControllerResult", () => ({
  createHeaderSyncControllerResult: jest.fn(),
}));

jest.mock("@/hooks/useHeaderSyncFeedbackActions", () => ({
  useHeaderSyncFeedbackActions: jest.fn(),
}));

jest.mock("@/hooks/useHeaderSync", () => ({
  useHeaderSync: jest.fn(),
}));

import { createHeaderSyncControllerResult } from "@/hooks/headerSyncControllerResult";
import { useHeaderSyncFeedbackActions } from "@/hooks/useHeaderSyncFeedbackActions";
import { useHeaderSync } from "@/hooks/useHeaderSync";

describe("useHeaderSyncController", () => {
  beforeEach(() => {
    setupHeaderHooksMocks();
    jest.clearAllMocks();
  });

  it("結果ごとのメッセージを返す", () => {
    expect(getHeaderSyncFeedbackMessage("uploaded")).toBe(
      "現在のローカルデータをクラウドへアップロードしました。",
    );
    expect(getHeaderSyncFeedbackMessage("downloaded")).toBe(
      "最後にアップロードされたクラウドデータをダウンロードして反映します。",
    );
    expect(getHeaderSyncFeedbackMessage("failed")).toBe(
      "同期に失敗しました。通信状況を確認して再試行してください。",
    );
    expect(getHeaderSyncFeedbackMessage("skipped")).toBeNull();
    expect(getHeaderSyncFeedbackMessage("cancelled")).toBeNull();
  });

  it("sync hook と feedback action hook を compose する", async () => {
    const handleUpload = jest.fn();
    const handleDownload = jest.fn();
    const handleUploadClick = jest.fn().mockResolvedValue(undefined);
    const handleDownloadClick = jest.fn().mockResolvedValue(undefined);
    const controllerResult = {
      syncStatus: { isSyncing: false, message: "同期済み", timestamp: null },
      handleUploadClick,
      handleDownloadClick,
    };

    (useHeaderSync as jest.Mock).mockReturnValue({
      syncStatus: {
        isSyncing: false,
        lastSyncTime: null,
        localLastModified: null,
        remoteLastModified: null,
        hasRemoteChanges: false,
        hasLocalChanges: false,
        error: null,
      },
      handleUpload,
      handleDownload,
    });
    (useHeaderSyncFeedbackActions as jest.Mock).mockReturnValue({
      handleUploadClick,
      handleDownloadClick,
    });
    (createHeaderSyncControllerResult as jest.Mock).mockReturnValue(
      controllerResult,
    );

    const { result } = renderHook(() => useHeaderSyncController(headerSyncDeps));

    expect((useHeaderSync as jest.Mock).mock.calls[0]?.[0]).toBe(headerSyncDeps);
    expect(
      (useHeaderSync as jest.Mock).mock.calls[0]?.[0].uploadToFirestore,
    ).toBe(headerSyncDeps.uploadToFirestore);
    expect(useHeaderSyncFeedbackActions).toHaveBeenCalledWith({
      handleUpload,
      handleDownload,
    });
    expect(createHeaderSyncControllerResult).toHaveBeenCalledWith({
      syncStatus: expect.objectContaining({
        isSyncing: false,
        lastSyncTime: null,
        hasLocalChanges: false,
        hasRemoteChanges: false,
        error: null,
      }),
      handleUploadClick,
      handleDownloadClick,
    });
    expect(result.current).toBe(controllerResult);

    await act(async () => {
      await result.current.handleUploadClick();
      await result.current.handleDownloadClick();
    });

    expect(handleUploadClick).toHaveBeenCalled();
    expect(handleDownloadClick).toHaveBeenCalled();
  });
});
