/** @jest-environment node */
import type { Firestore } from "../adminSdk";
// onSchedule / onRequest は、渡された設定と処理本体をそのまま返すモックにする
jest.mock("firebase-functions/v2/scheduler", () => ({
  onSchedule: jest.fn((options: unknown, handler: unknown) => ({
    options,
    handler,
  })),
}));
jest.mock("firebase-functions/https", () => ({
  onRequest: jest.fn((options: unknown, handler: unknown) => ({
    options,
    handler,
  })),
}));
jest.mock("firebase-functions/logger", () => ({
  info: jest.fn(),
  error: jest.fn(),
}));
jest.mock("../date-utils", () => ({
  getCurrentNotificationContext: jest.fn(),
}));
jest.mock("../notification-helpers", () => ({
  processNotificationSubscriptions: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../cleanup-helpers", () => ({
  getCleanupThresholdDate: jest.fn(),
  deleteOldNotifications: jest.fn(),
  getSubscriptionThresholdDate: jest.fn(),
  deleteStaleSubscriptions: jest.fn(),
}));
jest.mock("../sync-helpers", () => ({
  handleSyncRoutinesRequest: jest.fn().mockResolvedValue(undefined),
}));

import * as logger from "firebase-functions/logger";
import {
  deleteOldNotifications,
  deleteStaleSubscriptions,
  getCleanupThresholdDate,
  getSubscriptionThresholdDate,
} from "../cleanup-helpers";
import { getCurrentNotificationContext } from "../date-utils";
import type { NotificationContext } from "../date-utils";
import { processNotificationSubscriptions } from "../notification-helpers";
import { checkNotifications } from "../notifications";
import { cleanupNotifications } from "../notificationCleanup";
import { syncRoutines } from "../sync";
import { handleSyncRoutinesRequest } from "../sync-helpers";

type CapturedFunction = {
  options: Record<string, unknown>;
  handler: (...args: unknown[]) => Promise<void>;
};

/** モックの onSchedule / onRequest が返した設定と処理本体を取り出す */
const capture = (value: unknown) => value as CapturedFunction;

const db = { id: "db" } as unknown as Firestore;

describe("Cloud Functions のエントリーポイント", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("checkNotifications", () => {
    const fn = capture(checkNotifications(db));

    it("毎分、東京リージョンで、JST のスケジュールとして起動する", () => {
      expect(fn.options).toEqual({
        schedule: "every 1 minutes",
        timeZone: "Asia/Tokyo",
        region: "asia-northeast1",
      });
    });

    it("起動時点のコンテキストで全ユーザーの通知処理を行う", async () => {
      const context: NotificationContext = {
        currentHour: 9,
        currentMinute: 0,
        currentDayOfWeek: 5,
        isHoliday: false,
        todayStr: "2026-10-30",
      };
      jest.mocked(getCurrentNotificationContext).mockReturnValue(context);

      await fn.handler();

      expect(processNotificationSubscriptions).toHaveBeenCalledWith(
        db,
        context,
      );
    });

    it("全ユーザーの処理の失敗はそのまま投げる（スケジューラーに失敗として残す）", async () => {
      jest
        .mocked(processNotificationSubscriptions)
        .mockRejectedValueOnce(new Error("users read failed"));

      await expect(fn.handler()).rejects.toThrow("users read failed");
    });
  });

  describe("cleanupNotifications", () => {
    const fn = capture(cleanupNotifications(db));

    beforeEach(() => {
      jest.mocked(deleteStaleSubscriptions).mockResolvedValue(0);
    });

    it("毎日 0 時（JST）に東京リージョンで起動する", () => {
      expect(fn.options).toEqual({
        schedule: "0 0 * * *",
        timeZone: "Asia/Tokyo",
        region: "asia-northeast1",
        timeoutSeconds: 300,
      });
    });

    it("閾値より古い送信履歴を削除し、件数をログに残す", async () => {
      const threshold = new Date("2026-10-29T00:00:00+09:00");
      jest.mocked(getCleanupThresholdDate).mockReturnValue(threshold);
      jest.mocked(deleteOldNotifications).mockResolvedValue(3);

      await fn.handler();

      expect(deleteOldNotifications).toHaveBeenCalledWith(db, threshold);
      expect(logger.info).toHaveBeenCalledWith("Deleted 3 old notifications");
    });

    it("削除が失敗したら例外を投げ、件数ログは出さない", async () => {
      const threshold = new Date("2026-10-29T00:00:00+09:00");
      jest.mocked(getCleanupThresholdDate).mockReturnValue(threshold);
      jest
        .mocked(deleteOldNotifications)
        .mockRejectedValue(new Error("commit failed"));

      await expect(fn.handler()).rejects.toThrow("commit failed");
      expect(logger.info).not.toHaveBeenCalledWith(
        expect.stringContaining("old notifications"),
      );
    });

    it("購読の閾値を渡して削除し、件数を出す。制限時間は 300 秒", async () => {
      const threshold = new Date("2026-03-18T00:00:00+09:00");
      jest.mocked(getSubscriptionThresholdDate).mockReturnValue(threshold);
      jest.mocked(deleteOldNotifications).mockResolvedValue(0);
      jest.mocked(deleteStaleSubscriptions).mockResolvedValue(3);
      const fn = capture(cleanupNotifications(db));

      await fn.handler();

      expect(fn.options).toMatchObject({ timeoutSeconds: 300 });
      expect(deleteStaleSubscriptions).toHaveBeenCalledWith(db, threshold);
      expect(logger.info).toHaveBeenCalledWith("Deleted 3 stale subscriptions");
    });

    it("履歴の削除が失敗しても、購読の削除の完了を待ってから失敗にする", async () => {
      let finish: (count: number) => void = () => {};
      jest
        .mocked(deleteStaleSubscriptions)
        .mockReturnValue(new Promise<number>((resolve) => (finish = resolve)));
      jest
        .mocked(deleteOldNotifications)
        .mockRejectedValue(new Error("history"));
      let settled = false;
      const run = capture(cleanupNotifications(db)).handler();
      const observed = run.finally(() => (settled = true));
      observed.catch(() => {});

      await new Promise((resolve) => setImmediate(resolve));
      expect(settled).toBe(false);
      finish(1);
      await expect(observed).rejects.toThrow("history");
      expect(logger.error).toHaveBeenCalled();
    });

    it("購読の削除が失敗しても履歴の削除は実行し、失敗にする", async () => {
      jest.mocked(deleteOldNotifications).mockResolvedValue(2);
      jest
        .mocked(deleteStaleSubscriptions)
        .mockRejectedValue(new Error("subs"));

      await expect(capture(cleanupNotifications(db)).handler()).rejects.toThrow(
        "subs",
      );
      expect(logger.info).toHaveBeenCalledWith("Deleted 2 old notifications");
    });
  });

  describe("syncRoutines", () => {
    const fn = capture(syncRoutines(db));

    it("東京リージョンの HTTPS 関数として公開する", () => {
      expect(fn.options).toEqual({ region: "asia-northeast1" });
    });

    it("リクエストとレスポンスを db とともに同期処理へ渡す", async () => {
      const req = { method: "POST" };
      const res = { status: jest.fn() };

      await fn.handler(req, res);

      expect(handleSyncRoutinesRequest).toHaveBeenCalledWith(req, res, db);
    });
  });
});
