import * as helpers from "../helpers";
import * as messages from "../helpersNotificationMessages";

describe("helpers notification message re-exports", () => {
  it("helpers の再エクスポートが文言モジュールと同一参照", () => {
    expect(helpers.ROUTINE_NOTIFICATION_MESSAGES).toBe(
      messages.ROUTINE_NOTIFICATION_MESSAGES,
    );
    expect(helpers.getRoutineNotificationBody).toBe(
      messages.getRoutineNotificationBody,
    );
  });
});
