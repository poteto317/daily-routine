import { checkLoadAccounts } from "./accountDataCases";
import { createTestAccount } from "./accountFixture";
import { createLoadAccountsAction } from "../accountAdminLoadActions";

const account = createTestAccount();

describe("accountAdminLoadActions", () => {
  checkLoadAccounts({ createLoadAccountsAction });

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
