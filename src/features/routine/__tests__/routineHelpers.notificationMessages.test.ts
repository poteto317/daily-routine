const SENTINEL_TITLE = "sentinel-title";
const SENTINEL_BODY = "sentinel-body";

jest.mock("../helpersNotificationMessages", () => ({
  ROUTINE_NOTIFICATION_MESSAGES: { title: "sentinel-title" },
  getRoutineNotificationBody: jest.fn(() => "sentinel-body"),
}));

import "./routineHelpers.test.setup";
import { sendBrowserNotification } from "../helpers";
import {
  baseRoutine,
  setupRoutineHelpersDefaults,
} from "./routineHelpers.test.setup";

describe("routine helpers notification messages wiring", () => {
  beforeEach(() => {
    setupRoutineHelpersDefaults();
  });

  it("Notification に文言モジュールの title/body と tag を渡す", () => {
    const NotificationMock = jest.fn() as jest.Mock & { permission: string };
    (
      global as unknown as { Notification: typeof NotificationMock }
    ).Notification = NotificationMock;
    NotificationMock.permission = "granted";

    expect(sendBrowserNotification(baseRoutine, "2024-01-01")).toBe(true);
    expect(NotificationMock).toHaveBeenCalledWith(
      SENTINEL_TITLE,
      expect.objectContaining({
        body: SENTINEL_BODY,
        tag: baseRoutine.id,
      }),
    );
  });
});
