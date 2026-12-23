import { createLoadAccountsAction } from "../accountAdminLoadActions";

const account = {
  uid: "u1",
  email: "user@example.com",
  displayName: "ユーザー",
  isAdmin: true,
  isAnonymous: false,
  isTestUser: false,
  createdAt: "2026-03-07T00:00:00.000Z",
  updatedAt: "2026-03-07T00:00:00.000Z",
};

describe("accountAdminLoadActions", () => {
  it("loadAccounts action が一覧取得成功時に state を更新する", async () => {
    const setAccounts = jest.fn();
    const setLoading = jest.fn();
    const setError = jest.fn();

    await createLoadAccountsAction({
      setAccounts,
      setLoading,
      setRefreshing: jest.fn(),
      setError,
      hasLoaded: () => false,
      markLoaded: jest.fn(),
      isLatest: () => true,
      getAccounts: async () => [account],
      loadErrorMessage: "failed",
    })();

    expect(setLoading).toHaveBeenNthCalledWith(1, true);
    expect(setError).toHaveBeenCalledWith(null);
    expect(setAccounts).toHaveBeenCalledWith([account]);
    expect(setLoading).toHaveBeenLastCalledWith(false);
  });

  it("loadAccounts action が失敗時に error を設定する", async () => {
    const setAccounts = jest.fn();
    const setLoading = jest.fn();
    const setError = jest.fn();
    const logError = jest.fn();
    const error = new Error("failed");

    await createLoadAccountsAction({
      setAccounts,
      setLoading,
      setRefreshing: jest.fn(),
      setError,
      hasLoaded: () => false,
      markLoaded: jest.fn(),
      isLatest: () => true,
      getAccounts: async () => {
        throw error;
      },
      loadErrorMessage: "load error",
      logError,
    })();

    expect(setAccounts).not.toHaveBeenCalled();
    expect(setError).toHaveBeenCalledWith("load error");
    expect(logError).toHaveBeenCalledWith(error);
    expect(setLoading).toHaveBeenLastCalledWith(false);
  });

  const setUp = ({ loaded = false, latest = true } = {}) => {
    const deps = {
      setAccounts: jest.fn(),
      setLoading: jest.fn(),
      setRefreshing: jest.fn(),
      setError: jest.fn(),
      getAccounts: jest.fn().mockResolvedValue([account]),
      loadErrorMessage: "load error",
      hasLoaded: () => loaded,
      markLoaded: jest.fn(),
      isLatest: () => latest,
      logError: jest.fn(),
    };
    return { deps, load: createLoadAccountsAction(deps) };
  };

  it("取得済みなら、loading を真にせず refreshing で読み直す", async () => {
    const { deps, load } = setUp({ loaded: true });
    await load();

    expect(deps.setLoading).not.toHaveBeenCalledWith(true);
    expect(deps.setRefreshing.mock.calls).toEqual([[true], [false]]);
    expect(deps.setAccounts).toHaveBeenCalledWith([account]);
  });

  it("取得できたときだけ markLoaded を呼ぶ", async () => {
    const succeeded = setUp();
    await succeeded.load();
    expect(succeeded.deps.markLoaded).toHaveBeenCalledTimes(1);

    const failed = setUp();
    failed.deps.getAccounts.mockRejectedValue(new Error("failed"));
    await failed.load();
    expect(failed.deps.markLoaded).not.toHaveBeenCalled();
  });

  it("後から始めた読み込みがあれば、成功しても失敗しても状態を変えず、失敗の記録は残す", async () => {
    for (const result of ["success", "failure"]) {
      const { deps, load } = setUp({ loaded: true, latest: false });
      const error = new Error("failed");
      if (result === "failure") deps.getAccounts.mockRejectedValue(error);
      await load();

      expect(deps.setAccounts).not.toHaveBeenCalled();
      expect(deps.markLoaded).not.toHaveBeenCalled();
      expect(deps.setError.mock.calls).toEqual([[null]]);
      expect(deps.setRefreshing.mock.calls).toEqual([[true]]);
      expect(deps.setLoading).not.toHaveBeenCalled();
      expect(deps.logError.mock.calls).toEqual(
        result === "failure" ? [[error]] : [],
      );
    }
  });
});
