import type { NotificationSchedule } from "./notification-types";

const sendAndWaitForReply = async (
  worker: ServiceWorker,
  message: Record<string, unknown>,
  timeoutMs: number,
): Promise<boolean> => {
  const { port1, port2 } = new MessageChannel();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<boolean>((resolve) => {
      port1.onmessage = (event) => resolve(Boolean(event.data?.success));
      worker.postMessage(message, [port2]);
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
  } finally {
    clearTimeout(timer);
    port1.onmessage = null;
    port1.close();
  }
};

const postMessageToActiveServiceWorker = async (
  type: string,
  timeoutMs: number,
  payload?: Record<string, unknown>,
): Promise<boolean> => {
  if (typeof window === "undefined") return false;
  if (!("serviceWorker" in navigator)) return false;

  try {
    const registration = await navigator.serviceWorker.ready;
    if (!registration?.active) return false;

    // 準備失敗と区別し、送信時の例外は呼び出し側に返す。
    return sendAndWaitForReply(
      registration.active,
      { type, ...payload },
      timeoutMs,
    );
  } catch {
    return false;
  }
};

export const scheduleNotifications = async (
  schedules: NotificationSchedule[],
): Promise<boolean> => {
  return postMessageToActiveServiceWorker("SCHEDULE_NOTIFICATIONS", 10000, {
    schedules,
  });
};

export const clearNotificationSchedules = async (): Promise<boolean> => {
  return postMessageToActiveServiceWorker("CLEAR_SCHEDULES", 5000);
};
