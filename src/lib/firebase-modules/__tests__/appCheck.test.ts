/** @jest-environment jsdom */

const ENTERPRISE_ENV = "NEXT_PUBLIC_FIREBASE_APPCHECK_ENTERPRISE_SITE_KEY";
const originalEnterprise = process.env[ENTERPRISE_ENV];
const SITE_KEY_ENV = "NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY";
const DEBUG_ENV = "NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN";
const PLANTED_TOKEN = "debug-token-should-not-leak";

const mockInitializeAppCheck = jest.fn();

jest.mock("firebase/app-check", () => ({
  initializeAppCheck: (...args: unknown[]) => mockInitializeAppCheck(...args),
  ReCaptchaEnterpriseProvider: class {
    readonly type = "enterprise";
    constructor(readonly siteKey: string) {}
  },
  ReCaptchaV3Provider: class {
    readonly siteKey: string;
    constructor(siteKey: string) {
      this.siteKey = siteKey;
    }
  },
}));

type DebugGlobal = typeof globalThis & {
  FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
};

const locationImpl = (
  window.location as unknown as Record<symbol, { _url: { host: string } }>
)[
  Object.getOwnPropertySymbols(window.location).find(
    (symbol) => String(symbol) === "Symbol(impl)",
  ) as symbol
];

const originalHost = locationImpl._url.host;
const originalSiteKey = process.env[SITE_KEY_ENV];
const originalDebugEnv = process.env[DEBUG_ENV];

const setHost = (host: string) => {
  locationImpl._url.host = host;
};

const loadAppCheck = async () => import("../appCheck");

beforeEach(() => {
  jest.resetModules();
  mockInitializeAppCheck.mockReset();
  delete process.env[ENTERPRISE_ENV];
  delete process.env[SITE_KEY_ENV];
  delete process.env[DEBUG_ENV];
  delete (globalThis as DebugGlobal).FIREBASE_APPCHECK_DEBUG_TOKEN;
  setHost(originalHost);
});

afterEach(() => {
  setHost(originalHost);
  if (originalEnterprise === undefined) delete process.env[ENTERPRISE_ENV];
  else process.env[ENTERPRISE_ENV] = originalEnterprise;
  if (originalSiteKey === undefined) delete process.env[SITE_KEY_ENV];
  else process.env[SITE_KEY_ENV] = originalSiteKey;
  if (originalDebugEnv === undefined) delete process.env[DEBUG_ENV];
  else process.env[DEBUG_ENV] = originalDebugEnv;
  delete (globalThis as DebugGlobal).FIREBASE_APPCHECK_DEBUG_TOKEN;
});

describe("initializeAppCheckIfBrowser", () => {
  it("Enterprise を優先し、公開サイトキーを整えて初期化する", async () => {
    process.env[ENTERPRISE_ENV] = "  enterprise-key ";
    process.env[SITE_KEY_ENV] = "old";
    const { initializeAppCheckIfBrowser, isAppCheckReady } =
      await loadAppCheck();
    initializeAppCheckIfBrowser({} as never);
    expect(mockInitializeAppCheck.mock.calls[0][1].provider).toMatchObject({
      type: "enterprise",
      siteKey: "enterprise-key",
    });
    expect(isAppCheckReady()).toBe(true);
  });

  it("サイトキーがあるとき reCAPTCHA v3 と自動更新で 1 回だけ初期化する", async () => {
    process.env[ENTERPRISE_ENV] = "your-enterprise-site-key";
    process.env[SITE_KEY_ENV] = "test-site-key";
    const { initializeAppCheckIfBrowser, isAppCheckReady } =
      await loadAppCheck();
    const app = { name: "[DEFAULT]" };

    initializeAppCheckIfBrowser(app as never);
    initializeAppCheckIfBrowser(app as never);
    initializeAppCheckIfBrowser({ name: "temporary" } as never);

    expect(mockInitializeAppCheck).toHaveBeenCalledTimes(2);
    const [calledApp, options] = mockInitializeAppCheck.mock.calls[0] as [
      unknown,
      { provider: { siteKey: string }; isTokenAutoRefreshEnabled: boolean },
    ];
    expect(calledApp).toBe(app);
    expect(options.isTokenAutoRefreshEnabled).toBe(true);
    expect(options.provider.siteKey).toBe("test-site-key");
    expect(isAppCheckReady()).toBe(true);
  });

  it.each([undefined, "", "   ", "your-recaptcha-site-key"])(
    "サイトキーが %s のときは初期化せず準備なしにする",
    async (siteKey) => {
      if (siteKey === undefined) delete process.env[SITE_KEY_ENV];
      else process.env[SITE_KEY_ENV] = siteKey;
      const { initializeAppCheckIfBrowser, isAppCheckReady } =
        await loadAppCheck();

      initializeAppCheckIfBrowser({ name: "[DEFAULT]" } as never);

      expect(mockInitializeAppCheck).not.toHaveBeenCalled();
      expect(isAppCheckReady()).toBe(false);
    },
  );

  it.each(["localhost", "127.0.0.1", "::1", "[::1]"])(
    "ホスト %s でグローバル未設定なら初期化の直前にデバッグフラグを true にする",
    async (host) => {
      process.env[SITE_KEY_ENV] = "test-site-key";
      setHost(host);
      expect(window.location.hostname).toBe(host);
      let seen: boolean | string | undefined;
      mockInitializeAppCheck.mockImplementation(() => {
        seen = (globalThis as DebugGlobal).FIREBASE_APPCHECK_DEBUG_TOKEN;
      });
      const { initializeAppCheckIfBrowser } = await loadAppCheck();

      initializeAppCheckIfBrowser({ name: "[DEFAULT]" } as never);

      expect(seen).toBe(true);
    },
  );

  it("本番ホストではデバッグフラグを true にしない", async () => {
    process.env[SITE_KEY_ENV] = "test-site-key";
    setHost("example.com");
    let seen: boolean | string | undefined = "unset";
    mockInitializeAppCheck.mockImplementation(() => {
      seen = (globalThis as DebugGlobal).FIREBASE_APPCHECK_DEBUG_TOKEN;
    });
    const { initializeAppCheckIfBrowser } = await loadAppCheck();

    initializeAppCheckIfBrowser({ name: "[DEFAULT]" } as never);

    expect(seen).toBeUndefined();
  });

  it.each(["localhost", "127.0.0.1", "::1", "[::1]"])(
    "ホスト %s で開発者が入れたデバッグトークンは上書きしない",
    async (host) => {
      process.env[SITE_KEY_ENV] = "test-site-key";
      setHost(host);
      (globalThis as DebugGlobal).FIREBASE_APPCHECK_DEBUG_TOKEN = PLANTED_TOKEN;
      let seen: boolean | string | undefined;
      mockInitializeAppCheck.mockImplementation(() => {
        seen = (globalThis as DebugGlobal).FIREBASE_APPCHECK_DEBUG_TOKEN;
      });
      const { initializeAppCheckIfBrowser } = await loadAppCheck();

      initializeAppCheckIfBrowser({ name: "[DEFAULT]" } as never);

      expect(seen).toBe(PLANTED_TOKEN);
      expect((globalThis as DebugGlobal).FIREBASE_APPCHECK_DEBUG_TOKEN).toBe(
        PLANTED_TOKEN,
      );
    },
  );

  it("デバッグトークンの値をコンソールへ出さない", async () => {
    process.env[SITE_KEY_ENV] = "test-site-key";
    setHost("localhost");
    (globalThis as DebugGlobal).FIREBASE_APPCHECK_DEBUG_TOKEN = PLANTED_TOKEN;
    const spies = (["log", "info", "warn", "error"] as const).map((method) =>
      jest.spyOn(console, method).mockImplementation(() => undefined),
    );
    const { initializeAppCheckIfBrowser } = await loadAppCheck();

    initializeAppCheckIfBrowser({ name: "[DEFAULT]" } as never);

    for (const spy of spies) {
      for (const call of spy.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(PLANTED_TOKEN);
      }
      spy.mockRestore();
    }
  });

  it("デバッグ用の環境変数をグローバルへ写さない", async () => {
    process.env[SITE_KEY_ENV] = "test-site-key";
    process.env[DEBUG_ENV] = PLANTED_TOKEN;
    setHost("localhost");
    let seen: boolean | string | undefined;
    mockInitializeAppCheck.mockImplementation(() => {
      seen = (globalThis as DebugGlobal).FIREBASE_APPCHECK_DEBUG_TOKEN;
    });
    const { initializeAppCheckIfBrowser } = await loadAppCheck();

    initializeAppCheckIfBrowser({ name: "[DEFAULT]" } as never);

    expect(seen).toBe(true);
    expect(seen).not.toBe(PLANTED_TOKEN);
  });
});
