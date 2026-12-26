/** @jest-environment node */
const mockGetUser = jest.fn().mockResolvedValue({
  email: "user@example.com",
  providerData: [{ providerId: "password" }],
});
jest.mock("firebase-admin/auth", () => ({
  getAuth: jest.fn(() => ({
    getUser: (...args: unknown[]) => mockGetUser(...args),
  })),
}));

const mockHandleBugReport = jest.fn().mockResolvedValue(undefined);
const mockLoadHandler = jest.fn(() => ({
  handleBugReport: mockHandleBugReport,
}));
// 静的 import への退行と NodeNext の出力先の両方を監視する。
jest.mock("../handleBugReport", () => mockLoadHandler());
jest.mock("../handleBugReport.js", () => mockLoadHandler(), { virtual: true });

const mockBucket = { name: "default-bucket", file: jest.fn() };
const mockBucketFn = jest.fn().mockReturnValue(mockBucket);
jest.mock("firebase-admin/storage", () => ({
  getStorage: jest.fn(() => ({
    bucket: mockBucketFn,
  })),
}));

const mockCreatedStore = {
  getSize: jest.fn(),
  download: jest.fn(),
  getDownloadUrl: jest.fn(),
};
jest.mock("../storageImageStore", () => ({
  createStorageImageStore: jest.fn(() => mockCreatedStore),
}));

import { createFakeFirestore } from "../../agentApi/__tests__/fakeFirestore";
import { onBugReportCreated } from "../onBugReportCreated";
import { PROCESSING_LOCK_TIMEOUT_MS } from "../constants";
import { CLAUDE_TIMEOUT_MS } from "../../claude/claudeClient";
import { SCRUM_BOARD_MAX_DURATION_MS } from "../createScrumBoardItem";
import { createStorageImageStore } from "../storageImageStore";

/** onDocumentCreated が返す関数に付く、デプロイ設定（エンドポイント）の一部 */
type EndpointLike = {
  __endpoint: {
    timeoutSeconds?: number;
    availableMemoryMb?: number;
    secretEnvironmentVariables?: { key: string }[];
  };
};

const endpointOf = () =>
  (onBugReportCreated({} as never) as unknown as EndpointLike).__endpoint;

describe("onBugReportCreated のトリガー設定", () => {
  it("関数登録時は報告処理を読み込まない", () => {
    endpointOf();
    expect(mockLoadHandler).not.toHaveBeenCalled();
  });

  it("Claude（再整形を含む最大 2 回）と かんばん API（ログアウト含む）の呼び出しの上限を合わせても収まるタイムアウト（180秒）を指定する", () => {
    const timeoutSeconds = endpointOf().timeoutSeconds;
    expect(timeoutSeconds).toBe(180);
    expect((timeoutSeconds ?? 0) * 1000).toBeGreaterThan(
      CLAUDE_TIMEOUT_MS * 2 + SCRUM_BOARD_MAX_DURATION_MS,
    );
  });

  it("画像を扱うためメモリ上限を 512MiB（availableMemoryMb: 512）に設定する", () => {
    expect(endpointOf().availableMemoryMb).toBe(512);
  });

  it("関数のタイムアウトは処理ロックの期限より短い（打ち切り後の再実行で二重に起票しない）", () => {
    const timeoutSeconds = endpointOf().timeoutSeconds ?? 0;
    expect(timeoutSeconds * 1000).toBeLessThan(PROCESSING_LOCK_TIMEOUT_MS);
  });

  it("スクラムかんばんと Claude の両方の Secret を宣言する", () => {
    const keys = (endpointOf().secretEnvironmentVariables ?? []).map(
      (secret) => secret.key,
    );
    expect(keys).toEqual(
      expect.arrayContaining(["SCRUM_BOARD_CREDENTIALS", "ANTHROPIC_API_KEY"]),
    );
  });

  describe("Secret とパラメータの受け渡し", () => {
    const ENV_KEYS = [
      "ANTHROPIC_API_KEY",
      "BUG_REPORT_PROJECT_DAILY_LIMIT",
      "BUG_REPORT_USER_DAILY_LIMIT",
      "SCRUM_BOARD_CREDENTIALS",
      "SCRUM_BOARD_ORIGIN",
      "SCRUM_BOARD_PROJECT_ID",
    ];
    const originalEnv = Object.fromEntries(
      ENV_KEYS.map((key) => [key, process.env[key]]),
    );

    afterEach(() => {
      for (const key of ENV_KEYS) {
        const value = originalEnv[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      jest.clearAllMocks();
    });

    it("各 Secret の値と createImageStore を handleBugReport へ渡す", async () => {
      process.env.ANTHROPIC_API_KEY = "anthropic-key";
      process.env.SCRUM_BOARD_CREDENTIALS = "board-user:password";
      process.env.SCRUM_BOARD_PROJECT_ID = "27";
      process.env.SCRUM_BOARD_ORIGIN = "https://board.example.test";
      const fn = onBugReportCreated({
        collection: () => ({ doc: () => ({}) }),
      } as never) as unknown as { run(event: unknown): Promise<void> };

      await fn.run({ data: {}, params: { reportId: "r1" } });

      const [reportId, , deps] = mockHandleBugReport.mock.calls[0];
      expect(reportId).toBe("r1");
      expect(deps.anthropicApiKey).toBe("anthropic-key");
      expect(deps.credentials).toBe("board-user:password");
      expect(deps.projectId).toBe(27);
      expect(deps.origin).toBe("https://board.example.test");
      expect(typeof deps.createImageStore).toBe("function");

      const store = deps.createImageStore();
      expect(mockBucketFn).toHaveBeenCalledTimes(1);
      expect(createStorageImageStore).toHaveBeenCalledWith(mockBucket);
      expect(store).toBe(mockCreatedStore);
    });

    it.each(["BUG_REPORT_USER_DAILY_LIMIT", "BUG_REPORT_PROJECT_DAILY_LIMIT"])(
      "enforces %s through the trigger's claim callback",
      async (key) => {
        process.env.ANTHROPIC_API_KEY = "test-key";
        process.env.SCRUM_BOARD_CREDENTIALS = "test-credentials";
        process.env.SCRUM_BOARD_PROJECT_ID = "27";
        process.env.BUG_REPORT_PROJECT_DAILY_LIMIT = "20";
        process.env.BUG_REPORT_USER_DAILY_LIMIT = "2";
        process.env[key] = "0";
        const { db, get } = createFakeFirestore({
          "bugReports/r1": { status: "pending", uid: "test-user" },
        });
        const fn = onBugReportCreated(db) as unknown as {
          run(event: unknown): Promise<void>;
        };

        await fn.run({ data: {}, params: { reportId: "r1" } });

        const [, , deps] = mockHandleBugReport.mock.calls[0];
        await expect(deps.claimProcessing()).resolves.toBe(false);
        expect(get("bugReports/r1")).toMatchObject({
          status: "error",
          errorCode: "quota_exceeded",
        });
      },
    );

    it("checkOwnerAllowed は getUser の匿名判定を claim より先に渡す", async () => {
      process.env.ANTHROPIC_API_KEY = "test-key";
      process.env.SCRUM_BOARD_CREDENTIALS = "test-credentials";
      process.env.SCRUM_BOARD_PROJECT_ID = "27";
      mockGetUser.mockResolvedValueOnce({
        email: undefined,
        providerData: [],
      });
      const { db } = createFakeFirestore({
        "bugReports/r1": { status: "pending", uid: "anon-user" },
      });
      const fn = onBugReportCreated(db) as unknown as {
        run(event: unknown): Promise<void>;
      };

      await fn.run({ data: {}, params: { reportId: "r1" } });

      const [, , deps] = mockHandleBugReport.mock.calls[0];
      expect(typeof deps.checkOwnerAllowed).toBe("function");
      expect(typeof deps.claimProcessing).toBe("function");
      await expect(deps.checkOwnerAllowed("anon-user")).resolves.toBe(
        "anonymous_not_allowed",
      );
      expect(mockGetUser).toHaveBeenCalledWith("anon-user");
    });

    it("rejectAnonymousOwner はトリガーの報告に匿名の拒否を書く", async () => {
      process.env.ANTHROPIC_API_KEY = "test-key";
      process.env.SCRUM_BOARD_CREDENTIALS = "test-credentials";
      process.env.SCRUM_BOARD_PROJECT_ID = "27";
      const { db, get } = createFakeFirestore({
        "bugReports/r1": { status: "pending", uid: "anon-user" },
      });
      const fn = onBugReportCreated(db) as unknown as {
        run(event: unknown): Promise<void>;
      };

      await fn.run({ data: {}, params: { reportId: "r1" } });

      const [, , deps] = mockHandleBugReport.mock.calls[0];
      await expect(deps.rejectAnonymousOwner()).resolves.toBe(true);
      expect(get("bugReports/r1")).toMatchObject({
        status: "error",
        errorCode: "anonymous_not_allowed",
      });
    });
  });
});
