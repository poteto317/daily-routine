import type { Firestore } from "./adminSdk";
import { onSchedule } from "firebase-functions/v2/scheduler";
import * as logger from "firebase-functions/logger";
import {
  deleteOldNotifications,
  deleteStaleSubscriptions,
  getCleanupThresholdDate,
  getSubscriptionThresholdDate,
} from "./cleanup-helpers";

/**
 * 毎日午前0時に古い通知履歴と使われていない端末の登録を削除
 */
export const cleanupNotifications = (db: Firestore) =>
  onSchedule(
    {
      schedule: "0 0 * * *",
      timeZone: "Asia/Tokyo",
      region: "asia-northeast1",
      timeoutSeconds: 300,
    },
    async () => {
      // 片方の失敗でもう片方が止まらないようにする
      const results = await Promise.allSettled([
        deleteOldNotifications(db, getCleanupThresholdDate()).then((count) =>
          logger.info(`Deleted ${count} old notifications`),
        ),
        deleteStaleSubscriptions(db, getSubscriptionThresholdDate()).then(
          (count) => logger.info(`Deleted ${count} stale subscriptions`),
        ),
      ]);
      const failures = results.flatMap((result) =>
        result.status === "rejected" ? [result.reason] : [],
      );
      if (failures.length === 0) return;
      failures.forEach((reason) => logger.error("Cleanup failed", reason));
      throw failures[0];
    },
  );
