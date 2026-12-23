const app = { name: "[DEFAULT]" };
const messaging = { id: "messaging" };

/** 結果をモジュールに 1 つだけ持つため、テストごとに読み込み直す */
const setUp = async ({ withApp = true, importFails = false } = {}) => {
  const isSupported = jest.fn(async () => true);
  const getMessaging = jest.fn<unknown, unknown[]>(() => messaging);
  const factory = jest.fn(() => ({
    deleteToken: jest.fn(),
    getMessaging,
    getToken: jest.fn(),
    isSupported,
  }));
  if (importFails) {
    factory.mockImplementationOnce(() => {
      throw new Error("Loading chunk failed");
    });
  }
  jest.resetModules();
  jest.doMock("firebase/messaging", factory);
  const { loadMessaging } = await import("../messagingLoader");
  const { setFirebaseState } = await import("../state");
  setFirebaseState({ app: withApp ? (app as never) : null });
  return {
    factory,
    getMessaging,
    isSupported,
    loadMessaging,
    setFirebaseState,
  };
};

describe("loadMessaging", () => {
  it("呼ばれるまで SDK を読み込まない", async () => {
    const { factory, loadMessaging } = await setUp();
    expect(factory).not.toHaveBeenCalled();
    await loadMessaging();
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it("同時に呼ばれても、後で呼ばれても、初期化は 1 回だけ", async () => {
    const { getMessaging, isSupported, loadMessaging } = await setUp();
    const [first, second] = await Promise.all([
      loadMessaging(),
      loadMessaging(),
    ]);
    expect(first).toMatchObject({ messaging });
    expect(second).toBe(first);
    expect(await loadMessaging()).toBe(first);
    expect(isSupported).toHaveBeenCalledTimes(1);
    expect(getMessaging.mock.calls).toEqual([[app]]);
  });

  it("対応していなければ null を返し、次に呼ばれても確かめ直さない", async () => {
    const { getMessaging, isSupported, loadMessaging } = await setUp();
    isSupported.mockResolvedValue(false);
    await expect(loadMessaging()).resolves.toBeNull();
    await expect(loadMessaging()).resolves.toBeNull();
    expect(isSupported).toHaveBeenCalledTimes(1);
    expect(getMessaging).not.toHaveBeenCalled();
  });

  it("コードを読み込めなければ例外になり、次の呼び出しでやり直す", async () => {
    const { loadMessaging } = await setUp({ importFails: true });
    await expect(loadMessaging()).rejects.toThrow("Loading chunk failed");
    await expect(loadMessaging()).resolves.toMatchObject({ messaging });
  });

  it("初期化が例外になっても、次の呼び出しでやり直す", async () => {
    const { getMessaging, loadMessaging } = await setUp();
    getMessaging.mockImplementationOnce(() => {
      throw new Error("missing-app-config-values");
    });
    await expect(loadMessaging()).rejects.toThrow("missing-app-config-values");
    await expect(loadMessaging()).resolves.toMatchObject({ messaging });
  });

  it("App が初期化されていなければ null を返す", async () => {
    const { getMessaging, loadMessaging } = await setUp({ withApp: false });
    await expect(loadMessaging()).resolves.toBeNull();
    expect(getMessaging).not.toHaveBeenCalled();
  });

  it("対応の判定の間に App が消えていれば初期化しない", async () => {
    const { getMessaging, isSupported, loadMessaging, setFirebaseState } =
      await setUp();
    const supported = Promise.withResolvers<boolean>();
    isSupported.mockReturnValue(supported.promise);
    const result = loadMessaging();
    setFirebaseState({ app: null });
    supported.resolve(true);
    await expect(result).resolves.toBeNull();
    expect(getMessaging).not.toHaveBeenCalled();
  });
});
