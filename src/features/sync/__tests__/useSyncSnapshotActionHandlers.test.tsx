import { act, renderHook } from "@testing-library/react";

jest.mock("../sync", () => ({
  applySyncSnapshot: jest.fn(),
  deleteSyncSnapshot: jest.fn(),
  isSnapshotTaskTimeout: (error: unknown) =>
    (error as { code?: string }).code === "sync-timeout",
}));

jest.mock("@/hooks/headerSyncReload", () => ({
  reloadAfterDownload: jest.fn(),
}));

import { reloadAfterDownload } from "@/hooks/headerSyncReload";
import { applySyncSnapshot, deleteSyncSnapshot } from "../sync";
import texts from "../locales/ja.json";
import { useSyncSnapshotActionHandlers } from "../useSyncSnapshotActionHandlers";

describe("useSyncSnapshotActionHandlers", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(window, "alert").mockImplementation(() => undefined);
    jest.spyOn(window, "confirm").mockReturnValue(true);
  });

  afterEach(() => {
    (window.alert as jest.Mock).mockRestore();
    (window.confirm as jest.Mock).mockRestore();
  });

  it("履歴適用成功時に通知とリロードを実行し、失敗の alert は出さず、true を返す", async () => {
    const setActiveSnapshotId = jest.fn();
    const setSnapshots = jest.fn();
    const { result } = renderHook(() =>
      useSyncSnapshotActionHandlers({ setActiveSnapshotId, setSnapshots }),
    );

    let applied: boolean | undefined;
    await act(async () => {
      applied = await result.current.handleApply("snapshot-1");
    });

    expect(setActiveSnapshotId).toHaveBeenNthCalledWith(1, "snapshot-1");
    expect(applySyncSnapshot).toHaveBeenCalledWith("snapshot-1");
    expect(window.alert).toHaveBeenCalledWith(
      texts.snapshotManager.applySuccess,
    );
    expect(window.alert).not.toHaveBeenCalledWith(
      texts.snapshotManager.applyFailed,
    );
    expect(reloadAfterDownload).toHaveBeenCalled();
    expect(setActiveSnapshotId).toHaveBeenLastCalledWith(null);
    expect(applied).toBe(true);
  });

  it("履歴適用失敗時に失敗の alert を出し、成功の alert もリロードもせず、適用中の表示を戻して false を返す", async () => {
    (applySyncSnapshot as jest.Mock).mockRejectedValueOnce(
      new Error("apply failed"),
    );
    const setActiveSnapshotId = jest.fn();
    const setSnapshots = jest.fn();
    const { result } = renderHook(() =>
      useSyncSnapshotActionHandlers({ setActiveSnapshotId, setSnapshots }),
    );

    let applied: boolean | undefined;
    await act(async () => {
      applied = await result.current.handleApply("snapshot-1");
    });

    expect(applySyncSnapshot).toHaveBeenCalledWith("snapshot-1");
    expect(window.alert).toHaveBeenCalledWith(
      texts.snapshotManager.applyFailed,
    );
    expect(window.alert).not.toHaveBeenCalledWith(
      texts.snapshotManager.applySuccess,
    );
    expect(reloadAfterDownload).not.toHaveBeenCalled();
    expect(setActiveSnapshotId.mock.calls).toEqual([["snapshot-1"], [null]]);
    expect(applied).toBe(false);
  });

  it("履歴削除成功時に一覧から除外し、失敗の alert は出さず、true を返す", async () => {
    const setActiveSnapshotId = jest.fn();
    const setSnapshots = jest.fn();
    const { result } = renderHook(() =>
      useSyncSnapshotActionHandlers({ setActiveSnapshotId, setSnapshots }),
    );

    let deleted: boolean | undefined;
    await act(async () => {
      deleted = await result.current.handleDelete("snapshot-1");
    });

    expect(deleteSyncSnapshot).toHaveBeenCalledWith("snapshot-1");
    expect(setSnapshots).toHaveBeenCalledWith(expect.any(Function));
    expect(window.alert).not.toHaveBeenCalledWith(
      texts.snapshotManager.deleteFailed,
    );
    expect(setActiveSnapshotId).toHaveBeenNthCalledWith(1, "snapshot-1");
    expect(setActiveSnapshotId).toHaveBeenLastCalledWith(null);
    expect(deleted).toBe(true);
  });

  it("履歴削除失敗時に失敗の alert を出し、一覧を変えず、削除中の表示を戻して false を返す", async () => {
    (deleteSyncSnapshot as jest.Mock).mockRejectedValueOnce(
      new Error("delete failed"),
    );
    const setActiveSnapshotId = jest.fn();
    const setSnapshots = jest.fn();
    const { result } = renderHook(() =>
      useSyncSnapshotActionHandlers({ setActiveSnapshotId, setSnapshots }),
    );

    let deleted: boolean | undefined;
    await act(async () => {
      deleted = await result.current.handleDelete("snapshot-1");
    });

    expect(deleteSyncSnapshot).toHaveBeenCalledWith("snapshot-1");
    expect(window.alert).toHaveBeenCalledWith(
      texts.snapshotManager.deleteFailed,
    );
    expect(setSnapshots).not.toHaveBeenCalled();
    expect(setActiveSnapshotId.mock.calls).toEqual([["snapshot-1"], [null]]);
    expect(deleted).toBe(false);
  });

  it("履歴削除をキャンセルした場合は削除しない", async () => {
    (window.confirm as jest.Mock).mockReturnValueOnce(false);
    const setActiveSnapshotId = jest.fn();
    const setSnapshots = jest.fn();
    const { result } = renderHook(() =>
      useSyncSnapshotActionHandlers({ setActiveSnapshotId, setSnapshots }),
    );

    await act(async () => {
      await result.current.handleDelete("snapshot-1");
    });

    expect(deleteSyncSnapshot).not.toHaveBeenCalled();
    expect(setSnapshots).not.toHaveBeenCalled();
    expect(setActiveSnapshotId).not.toHaveBeenCalled();
  });

  it("履歴適用は確認してから行う", async () => {
    const { result } = renderHook(() =>
      useSyncSnapshotActionHandlers({
        setActiveSnapshotId: jest.fn(),
        setSnapshots: jest.fn(),
      }),
    );

    await act(async () => {
      await result.current.handleApply("snapshot-1");
    });

    expect(window.confirm).toHaveBeenCalledWith(
      texts.snapshotManager.applyConfirm,
    );
  });

  it("履歴適用をキャンセルした場合は、復元もリロードもしない", async () => {
    (window.confirm as jest.Mock).mockReturnValueOnce(false);
    const setActiveSnapshotId = jest.fn();
    const { result } = renderHook(() =>
      useSyncSnapshotActionHandlers({
        setActiveSnapshotId,
        setSnapshots: jest.fn(),
      }),
    );

    let applied: boolean | undefined;
    await act(async () => {
      applied = await result.current.handleApply("snapshot-1");
    });

    expect(applySyncSnapshot).not.toHaveBeenCalled();
    expect(reloadAfterDownload).not.toHaveBeenCalled();
    expect(setActiveSnapshotId).not.toHaveBeenCalled();
    expect(window.alert).not.toHaveBeenCalled();
    expect(applied).toBe(false);
  });

  it.each(["handleApply", "handleDelete"] as const)(
    "%s が時間切れなら、ページの再読み込みを促す alert を出す",
    async (handler) => {
      const timeout = { code: "sync-timeout" };
      (applySyncSnapshot as jest.Mock).mockRejectedValueOnce(timeout);
      (deleteSyncSnapshot as jest.Mock).mockRejectedValueOnce(timeout);
      const setActiveSnapshotId = jest.fn();
      const { result } = renderHook(() =>
        useSyncSnapshotActionHandlers({
          setActiveSnapshotId,
          setSnapshots: jest.fn(),
        }),
      );

      await act(async () => {
        await result.current[handler]("snapshot-1");
      });

      expect(window.alert).toHaveBeenCalledWith(texts.snapshotManager.timeout);
      expect(setActiveSnapshotId).toHaveBeenLastCalledWith(null);
      (applySyncSnapshot as jest.Mock).mockReset();
      (deleteSyncSnapshot as jest.Mock).mockReset();
    },
  );
});
