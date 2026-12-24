import {
  clearNotificationSchedules,
  scheduleNotifications,
} from "../notification-messaging";
import type { NotificationSchedule } from "../notification-types";
import {
  closeReceivingPort,
  originalServiceWorker,
  setServiceWorker,
} from "./notification-messaging.test.setup";

describe("notification-messaging", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    closeReceivingPort.mockClear();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    setServiceWorker(originalServiceWorker);
  });

  describe("scheduleNotifications", () => {
    const schedules: NotificationSchedule[] = [
      {
        id: "r1-1",
        title: "朝食",
        body: "07:00の朝食",
        time: "07:00",
        minutesAfter: 0,
        dayOfWeek: 1,
      },
    ];

    it("activeなService Workerがなければfalseを返す", async () => {
      setServiceWorker({ ready: Promise.resolve({ active: null }) });

      await expect(scheduleNotifications(schedules)).resolves.toBe(false);
    });

    it("成功応答を受け取るとtrueを返し、正しいpayloadを送る", async () => {
      const postMessage = jest.fn((message, transfer) => {
        const [port2] = transfer as [MessagePort];
        port2.postMessage({ success: true });
      });
      setServiceWorker({
        ready: Promise.resolve({ active: { postMessage } }),
      });

      await expect(scheduleNotifications(schedules)).resolves.toBe(true);
      expect(jest.getTimerCount()).toBe(0);
      expect(closeReceivingPort).toHaveBeenCalledTimes(1);
      expect(postMessage).toHaveBeenCalledWith(
        { type: "SCHEDULE_NOTIFICATIONS", schedules },
        expect.any(Array),
      );
    });

    it("送信例外を呼び出し元に返してタイマーと受信ポートを解放する", async () => {
      const failure = new Error("post failed");
      const postMessage = () => {
        throw failure;
      };
      setServiceWorker({ ready: Promise.resolve({ active: { postMessage } }) });
      await expect(scheduleNotifications(schedules)).rejects.toBe(failure);
      expect(jest.getTimerCount()).toBe(0);
      expect(closeReceivingPort).toHaveBeenCalledTimes(1);
    });

    it("失敗応答を受け取るとfalseを返す", async () => {
      const postMessage = jest.fn((message, transfer) => {
        const [port2] = transfer as [MessagePort];
        port2.postMessage({ success: false });
      });
      setServiceWorker({
        ready: Promise.resolve({ active: { postMessage } }),
      });

      await expect(scheduleNotifications(schedules)).resolves.toBe(false);
    });

    it("応答がないままタイムアウトするとfalseを返す", async () => {
      jest.useFakeTimers();
      setServiceWorker({
        ready: Promise.resolve({ active: { postMessage: jest.fn() } }),
      });

      const resultPromise = scheduleNotifications(schedules);
      // navigator.serviceWorker.ready の await(microtask)を解決させてから
      // setTimeoutが登録された状態を確実に作った上でタイマーを進める
      await jest.advanceTimersByTimeAsync(0);
      await jest.advanceTimersByTimeAsync(10000);

      await expect(resultPromise).resolves.toBe(false);
      expect(closeReceivingPort).toHaveBeenCalledTimes(1);
    });

    it("Service Worker取得中に例外が起きるとfalseを返す", async () => {
      setServiceWorker({
        get ready() {
          throw new Error("unavailable");
        },
      });

      await expect(scheduleNotifications(schedules)).resolves.toBe(false);
    });
  });

  describe("clearNotificationSchedules", () => {
    it("activeなService Workerがなければfalseを返す", async () => {
      setServiceWorker({ ready: Promise.resolve({ active: null }) });

      await expect(clearNotificationSchedules()).resolves.toBe(false);
    });

    it("成功応答を受け取るとtrueを返し、CLEAR_SCHEDULESを送る", async () => {
      const postMessage = jest.fn((message, transfer) => {
        const [port2] = transfer as [MessagePort];
        port2.postMessage({ success: true });
      });
      setServiceWorker({
        ready: Promise.resolve({ active: { postMessage } }),
      });

      await expect(clearNotificationSchedules()).resolves.toBe(true);
      expect(postMessage).toHaveBeenCalledWith(
        { type: "CLEAR_SCHEDULES" },
        expect.any(Array),
      );
    });

    it("失敗応答を受け取るとfalseを返す", async () => {
      const postMessage = jest.fn((message, transfer) => {
        const [port2] = transfer as [MessagePort];
        port2.postMessage({ success: false });
      });
      setServiceWorker({
        ready: Promise.resolve({ active: { postMessage } }),
      });

      await expect(clearNotificationSchedules()).resolves.toBe(false);
    });

    it("Service Worker取得中に例外が起きるとfalseを返す", async () => {
      setServiceWorker({
        get ready() {
          throw new Error("unavailable");
        },
      });

      await expect(clearNotificationSchedules()).resolves.toBe(false);
    });

    it("応答がないままタイムアウトするとfalseを返す", async () => {
      jest.useFakeTimers();
      setServiceWorker({
        ready: Promise.resolve({ active: { postMessage: jest.fn() } }),
      });

      const resultPromise = clearNotificationSchedules();
      // navigator.serviceWorker.ready の await(microtask)を解決させてから
      // setTimeoutが登録された状態を確実に作った上でタイマーを進める
      await jest.advanceTimersByTimeAsync(0);
      await jest.advanceTimersByTimeAsync(5000);

      await expect(resultPromise).resolves.toBe(false);
      expect(closeReceivingPort).toHaveBeenCalledTimes(1);
    });
  });
});
