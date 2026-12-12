import { act, renderHook } from "@testing-library/react";
import { createHeaderSyncActionsResult } from "@/hooks/headerSyncActionsResult";
import {
  headerSyncDeps,
  mockDownloadFromFirestore,
  mockUploadToFirestore,
  setupHeaderHooksMocks,
} from "./header-hooks.test-setup";
import { useHeaderSyncActions } from "@/hooks/useHeaderSyncActions";
import * as headerSyncActions from "@/hooks/headerSyncActions";

jest.mock("@/hooks/headerSyncActionsResult", () => ({
  createHeaderSyncActionsResult: jest.fn(),
}));

describe("useHeaderSyncActions", () => {
  beforeEach(() => {
    setupHeaderHooksMocks();
    (createHeaderSyncActionsResult as jest.Mock).mockImplementation(
      (args) => args,
    );
  });

  it("sync中はskippedを返して同期APIを呼ばない", async () => {
    const resultShape = {
      handleUpload: jest.fn(),
      handleDownload: jest.fn(),
      composed: true,
    };
    (createHeaderSyncActionsResult as jest.Mock).mockReturnValue(resultShape);
    const uploadSpy = jest.spyOn(headerSyncActions, "runHeaderUpload");
    const { result } = renderHook(() =>
      useHeaderSyncActions(true, headerSyncDeps),
    );

    expect(result.current).toBe(resultShape);

    const builtActions = (createHeaderSyncActionsResult as jest.Mock).mock
      .calls[0][0] as {
      handleUpload: () => Promise<
        "skipped" | "uploaded" | "downloaded" | "failed"
      >;
      handleDownload: () => Promise<
        "skipped" | "uploaded" | "downloaded" | "failed"
      >;
    };

    let syncResult: Awaited<
      ReturnType<typeof builtActions.handleUpload>
    > | null = null;
    await act(async () => {
      syncResult = await builtActions.handleUpload();
    });

    expect(syncResult).toBe("skipped");
    expect(uploadSpy.mock.calls[0]?.[1]).toBe(headerSyncDeps);
    expect(uploadSpy.mock.calls[0]?.[1].uploadToFirestore).toBe(
      headerSyncDeps.uploadToFirestore,
    );
    expect(mockUploadToFirestore).not.toHaveBeenCalled();
    expect(mockDownloadFromFirestore).not.toHaveBeenCalled();
    uploadSpy.mockRestore();
  });

  it("アップロード成功時はuploadedを返す", async () => {
    mockUploadToFirestore.mockResolvedValue(undefined);
    const uploadSpy = jest.spyOn(headerSyncActions, "runHeaderUpload");
    renderHook(() => useHeaderSyncActions(false, headerSyncDeps));

    const builtActions = (createHeaderSyncActionsResult as jest.Mock).mock
      .calls[0][0] as {
      handleUpload: () => Promise<
        "skipped" | "uploaded" | "downloaded" | "failed"
      >;
      handleDownload: () => Promise<
        "skipped" | "uploaded" | "downloaded" | "failed"
      >;
    };

    let syncResult: Awaited<
      ReturnType<typeof builtActions.handleUpload>
    > | null = null;
    await act(async () => {
      syncResult = await builtActions.handleUpload();
    });

    expect(syncResult).toBe("uploaded");
    expect(uploadSpy.mock.calls[0]?.[1].uploadToFirestore).toBe(
      mockUploadToFirestore,
    );
    expect(mockUploadToFirestore).toHaveBeenCalledTimes(1);
    uploadSpy.mockRestore();
  });

  it("ダウンロード成功時はdownloadedを返す", async () => {
    mockDownloadFromFirestore.mockResolvedValue(undefined);
    const downloadSpy = jest.spyOn(headerSyncActions, "runHeaderDownload");
    renderHook(() => useHeaderSyncActions(false, headerSyncDeps));

    const builtActions = (createHeaderSyncActionsResult as jest.Mock).mock
      .calls[0][0] as {
      handleUpload: () => Promise<
        "skipped" | "uploaded" | "downloaded" | "failed"
      >;
      handleDownload: () => Promise<
        "skipped" | "uploaded" | "downloaded" | "failed"
      >;
    };

    let syncResult: Awaited<
      ReturnType<typeof builtActions.handleDownload>
    > | null = null;
    await act(async () => {
      syncResult = await builtActions.handleDownload();
    });

    expect(syncResult).toBe("downloaded");
    expect(downloadSpy.mock.calls[0]?.[1]).toBe(headerSyncDeps);
    expect(downloadSpy.mock.calls[0]?.[1].downloadFromFirestore).toBe(
      mockDownloadFromFirestore,
    );
    expect(downloadSpy.mock.calls[0]?.[1].isSyncUploadCancelledError).toBe(
      headerSyncDeps.isSyncUploadCancelledError,
    );
    expect(mockDownloadFromFirestore).toHaveBeenCalledWith({ reload: false });
    downloadSpy.mockRestore();
  });

  it("同期API失敗時はfailedを返す", async () => {
    mockUploadToFirestore.mockRejectedValue(new Error("sync error"));
    renderHook(() => useHeaderSyncActions(false, headerSyncDeps));

    const builtActions = (createHeaderSyncActionsResult as jest.Mock).mock
      .calls[0][0] as {
      handleUpload: () => Promise<
        "skipped" | "uploaded" | "downloaded" | "failed"
      >;
      handleDownload: () => Promise<
        "skipped" | "uploaded" | "downloaded" | "failed"
      >;
    };

    let syncResult: Awaited<
      ReturnType<typeof builtActions.handleUpload>
    > | null = null;
    await act(async () => {
      syncResult = await builtActions.handleUpload();
    });

    expect(syncResult).toBe("failed");
  });
});
