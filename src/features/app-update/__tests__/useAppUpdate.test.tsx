import { act, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { refreshDocumentCache } from "../documentCache";
import { claimAutoReload, hasUserInteracted, reloadPage } from "../pageReload";
import { useAppUpdate } from "../useAppUpdate";
import { fetchLatestVersion } from "../versionApi";

jest.mock("../documentCache");
jest.mock("../pageReload");
jest.mock("../versionApi");

const fetchLatest = jest.mocked(fetchLatestVersion);
const refresh = jest.mocked(refreshDocumentCache);
const interacted = jest.mocked(hasUserInteracted);
const claim = jest.mocked(claimAutoReload);
const reload = jest.mocked(reloadPage);

let visibility: DocumentVisibilityState = "visible";

const setVisibility = async (value: DocumentVisibilityState) => {
  visibility = value;
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
};

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

const renderUpdate = async (version = "v1", strict = false) => {
  const view = renderHook(() => useAppUpdate(version), {
    wrapper: strict ? StrictMode : undefined,
  });
  await act(async () => {});
  return view;
};

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();
  visibility = "visible";
  jest
    .spyOn(document, "visibilityState", "get")
    .mockImplementation(() => visibility);
  fetchLatest.mockResolvedValue("v2");
  refresh.mockResolvedValue(true);
  interacted.mockReturnValue(true);
  claim.mockReturnValue(true);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("確認の時点", () => {
  it("開いたとき、再び表示されたとき、表示中の 1 時間ごとに確認する", async () => {
    fetchLatest.mockResolvedValue("v1");
    await renderUpdate();
    expect(fetchLatest).toHaveBeenCalledTimes(1);

    await setVisibility("hidden");
    await act(() => jest.advanceTimersByTimeAsync(60 * 60 * 1000));
    expect(fetchLatest).toHaveBeenCalledTimes(1);

    await setVisibility("visible");
    expect(fetchLatest).toHaveBeenCalledTimes(2);

    await act(() => jest.advanceTimersByTimeAsync(60 * 60 * 1000));
    expect(fetchLatest).toHaveBeenCalledTimes(3);
  });

  it("確認中は新しい確認を始めない", async () => {
    const pending = deferred<string | null>();
    fetchLatest.mockReturnValue(pending.promise);
    await renderUpdate();
    await setVisibility("visible");
    expect(fetchLatest).toHaveBeenCalledTimes(1);
  });

  it("表示中の版が分からなければ確認しない", async () => {
    const { result } = await renderUpdate("");
    expect(fetchLatest).not.toHaveBeenCalled();
    expect(result.current.status).toBe("idle");
  });

  it("Strict Mode の二重マウントの後も確認が動く", async () => {
    const { result } = await renderUpdate("v1", true);
    expect(result.current.status).toBe("available");
  });

  it("表示中の版が変われば、旧版で始めた自動更新の完了を無視する", async () => {
    interacted.mockReturnValue(false);
    const pending = deferred<boolean>();
    refresh.mockReturnValueOnce(pending.promise);
    const { result, rerender } = renderHook(
      (version: string) => useAppUpdate(version),
      { initialProps: "v1" },
    );
    await act(async () => {});
    expect(refresh).toHaveBeenCalledTimes(1);
    rerender("v2");
    await act(async () => pending.resolve(true));
    expect(result.current.status).toBe("idle");
    expect(reload).not.toHaveBeenCalled();
  });

  it("非表示中に版が変わったとき、以前の判定や確認中の表示を残さない", async () => {
    const { result, rerender } = renderHook(
      (version: string) => useAppUpdate(version),
      { initialProps: "v1" },
    );
    await setVisibility("hidden");
    expect(result.current.status).toBe("available");
    const pending = deferred<string | null>();
    fetchLatest.mockReturnValueOnce(pending.promise);
    act(() => void result.current.checkForUpdates());
    rerender("v2");
    expect(result.current.status).toBe("idle");
    expect(result.current.checkStatus).toBe("unchecked");
    await act(async () => pending.resolve("v3"));
    expect(result.current.checkStatus).toBe("unchecked");
    await setVisibility("visible");
    expect(result.current.checkStatus).toBe("latest");
    rerender("");
    expect(result.current.checkStatus).toBe("unchecked");
  });

  it("アンマウントの後は確認も再読み込みもしない", async () => {
    interacted.mockReturnValue(false);
    const pending = deferred<boolean>();
    refresh.mockReturnValue(pending.promise);
    const { unmount } = await renderUpdate();
    unmount();
    await act(async () => pending.resolve(true));
    await setVisibility("visible");
    await act(() => jest.advanceTimersByTimeAsync(60 * 60 * 1000));
    expect(fetchLatest).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("版が違うとき", () => {
  it.each([["v1"], [null]])(
    "公開中の版が %s なら何もしない",
    async (latest) => {
      interacted.mockReturnValue(false);
      fetchLatest.mockResolvedValue(latest);
      const { result } = await renderUpdate();
      expect(result.current.status).toBe("idle");
      expect(reload).not.toHaveBeenCalled();
    },
  );

  it("操作済みなら再読み込みせずに知らせる", async () => {
    const { result } = await renderUpdate();
    expect(result.current.status).toBe("available");
    expect(claim).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("操作前なら HTML を取り直してから自動で再読み込みする", async () => {
    interacted.mockReturnValue(false);
    const { result } = await renderUpdate();
    expect(claim).toHaveBeenCalledWith("v2");
    expect(refresh.mock.invocationCallOrder[0]).toBeLessThan(
      reload.mock.invocationCallOrder[0],
    );
    expect(reload).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("idle");
  });

  it("その版へ自動で更新済みなら、繰り返さずに知らせる", async () => {
    interacted.mockReturnValue(false);
    claim.mockReturnValue(false);
    const { result } = await renderUpdate();
    expect(result.current.status).toBe("available");
    expect(reload).not.toHaveBeenCalled();
  });

  it("自動の更新で HTML を取り直せなければ知らせる", async () => {
    interacted.mockReturnValue(false);
    refresh.mockResolvedValue(false);
    const { result } = await renderUpdate();
    expect(result.current.status).toBe("available");
    expect(reload).not.toHaveBeenCalled();
  });

  it("自動の更新の途中で操作されたら、再読み込みせずに知らせる", async () => {
    interacted.mockReturnValueOnce(false).mockReturnValue(true);
    const { result } = await renderUpdate();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("available");
    expect(reload).not.toHaveBeenCalled();
  });

  it("公開中の版が表示中の版に戻ったら、知らせを消す", async () => {
    const { result } = await renderUpdate();
    fetchLatest.mockResolvedValue("v1");
    await setVisibility("visible");
    expect(result.current.status).toBe("idle");
  });

  it("「あとで」で消えても、表示し直すと同じ版をまた知らせる", async () => {
    const { result } = await renderUpdate();
    act(() => result.current.dismiss());
    expect(result.current.status).toBe("idle");
    await setVisibility("visible");
    expect(result.current.status).toBe("available");
  });
});

describe("dismiss", () => {
  it("押す前に始めた確認の結果で、知らせを出し直さない", async () => {
    const { result } = await renderUpdate();
    const pendingCheck = deferred<string | null>();
    fetchLatest.mockReturnValue(pendingCheck.promise);
    await setVisibility("visible");

    act(() => result.current.dismiss());
    await act(async () => pendingCheck.resolve("v2"));
    expect(result.current.status).toBe("idle");
  });
});

describe("update", () => {
  it("「更新」の途中で版が変わったら、古い完了で再読み込みせず新しい版を確認する", async () => {
    const pending = deferred<boolean>();
    refresh.mockReturnValueOnce(pending.promise);
    const { result, rerender } = renderHook(
      (version: string) => useAppUpdate(version),
      { initialProps: "v1" },
    );
    await act(async () => {});
    act(() => void result.current.update());
    await act(async () => rerender("v2"));
    await act(async () => pending.resolve(true));
    expect(reload).not.toHaveBeenCalled();
    expect(result.current.status).toBe("idle");
    expect(result.current.checkStatus).toBe("latest");
  });

  it("二度押しても 1 回だけ取り直し、終わってから再読み込みする", async () => {
    const pending = deferred<boolean>();
    refresh.mockReturnValue(pending.promise);
    const { result } = await renderUpdate();
    act(() => {
      void result.current.update();
      void result.current.update();
    });
    expect(result.current.status).toBe("updating");
    expect(reload).not.toHaveBeenCalled();

    await setVisibility("visible");
    expect(fetchLatest).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve(true));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("取り直せなければ再読み込みせずに失敗を知らせ、もう一度試せる", async () => {
    refresh.mockResolvedValueOnce(false);
    const { result } = await renderUpdate();
    await act(() => result.current.update());
    expect(result.current.status).toBe("failed");
    expect(reload).not.toHaveBeenCalled();

    await act(() => result.current.update());
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("押す前に始めた確認の結果は捨てる", async () => {
    const { result } = await renderUpdate();
    const pendingCheck = deferred<string | null>();
    fetchLatest.mockReturnValue(pendingCheck.promise);
    await setVisibility("visible");

    refresh.mockResolvedValueOnce(false);
    await act(() => result.current.update());
    await act(async () => pendingCheck.resolve("v2"));
    expect(result.current.status).toBe("failed");
  });
});

describe("設定からの更新確認", () => {
  it("手動確認では未操作の判定でも自動更新せず、案内だけを出す", async () => {
    interacted.mockReturnValue(false);
    fetchLatest.mockResolvedValueOnce("v1");
    const { result } = await renderUpdate();
    expect(result.current.checkStatus).toBe("latest");
    await act(() => result.current.checkForUpdates());
    expect(result.current.checkStatus).toBe("available");
    expect(result.current.status).toBe("available");
    expect(claim).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();

    act(() => result.current.dismiss());
    expect(result.current.status).toBe("idle");
    expect(result.current.checkStatus).toBe("available");
    await act(() => result.current.checkForUpdates());
    expect(result.current.status).toBe("available");
    fetchLatest.mockResolvedValueOnce("v1");
    await act(() => result.current.checkForUpdates());
    expect(result.current.checkStatus).toBe("latest");
    expect(result.current.status).toBe("idle");
  });

  it("確認に失敗したら直前の最新版判定を消し、再試行できる", async () => {
    fetchLatest.mockResolvedValueOnce("v1").mockResolvedValueOnce(null);
    const { result } = await renderUpdate();
    expect(result.current.checkStatus).toBe("latest");
    await act(() => result.current.checkForUpdates());
    expect(result.current.checkStatus).toBe("error");
    await act(() => result.current.checkForUpdates());
    expect(result.current.checkStatus).toBe("available");
    fetchLatest.mockResolvedValueOnce(null);
    await setVisibility("visible");
    expect(result.current.checkStatus).toBe("error");
    expect(result.current.status).toBe("available");
  });

  it("連打と画面復帰が重なっても手動確認を一度だけ行う", async () => {
    const { result } = await renderUpdate();
    const pending = deferred<string | null>();
    fetchLatest.mockReturnValue(pending.promise);
    act(() => {
      void result.current.checkForUpdates();
      void result.current.checkForUpdates();
    });
    expect(result.current.checkStatus).toBe("checking");
    await setVisibility("visible");
    expect(fetchLatest).toHaveBeenCalledTimes(2);
    await act(async () => pending.resolve("v1"));
    expect(result.current.checkStatus).toBe("latest");
  });

  it("自動確認中は手動で重複取得せず、版が切り替われば古い結果を捨てる", async () => {
    const pending = deferred<string | null>();
    fetchLatest.mockReturnValueOnce(pending.promise);
    const { result, rerender } = renderHook(
      (version: string) => useAppUpdate(version),
      { initialProps: "v1" },
    );
    act(() => void result.current.checkForUpdates());
    expect(fetchLatest).toHaveBeenCalledTimes(1);
    await act(async () => rerender("v2"));
    expect(result.current.checkStatus).toBe("latest");
    await act(async () => pending.resolve("v3"));
    expect(result.current.checkStatus).toBe("latest");
    expect(result.current.status).toBe("idle");
  });

  it("「あとで」の直前に始めた確認結果で案内や判定を上書きしない", async () => {
    const { result } = await renderUpdate();
    const pending = deferred<string | null>();
    fetchLatest.mockReturnValueOnce(pending.promise);
    act(() => void result.current.checkForUpdates());
    act(() => result.current.dismiss());
    await act(async () => pending.resolve("v1"));
    expect(result.current.status).toBe("idle");
    expect(result.current.checkStatus).toBe("available");
  });

  it("表示中の ID が空白だけなら自動でも手動でも確認しない", async () => {
    const { result } = await renderUpdate(" ");
    await act(() => result.current.checkForUpdates());
    expect(fetchLatest).not.toHaveBeenCalled();
    expect(result.current.checkStatus).toBe("unchecked");
  });
});
