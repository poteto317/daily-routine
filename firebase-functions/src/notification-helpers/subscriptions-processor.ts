import type { Firestore } from "../adminSdk";
import { NOTIFICATION_SUBSCRIPTIONS_COLLECTION } from "../constants";
import { type NotificationContext } from "../date-utils";
import { formatNotificationSlot } from "./notification-slots";
import { processUserNotifications } from "./process-user-notifications";

/**
 * 現在の HH:MM スロットに一致する登録だけ取得し、各登録の通知処理を実行する。
 * 全件取得へのフォールバックはしない。
 */
export const processNotificationSubscriptions = async (
  db: Firestore,
  context: NotificationContext,
): Promise<void> => {
  const slot = formatNotificationSlot(
    context.currentHour,
    context.currentMinute,
  );
  const subscriptions = await db
    .collection(NOTIFICATION_SUBSCRIPTIONS_COLLECTION)
    .where("notificationSlots", "array-contains", slot)
    .get();

  for (const subscription of subscriptions.docs) {
    await processUserNotifications({
      userData: subscription.data(),
      db,
      ...context,
    });
  }
};
