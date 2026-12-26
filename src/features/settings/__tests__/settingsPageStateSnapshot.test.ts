import { createBaseSettings } from "./settingsFixture";
import { createUpdatedSettingsSnapshot } from "../state/settingsPageStateSnapshot";

const baseSettings = createBaseSettings();

describe("settingsPageStateSnapshot", () => {
  it("form と trainDelay から保存用 settings snapshot を組み立てる", () => {
    expect(
      createUpdatedSettingsSnapshot({
        form: {
          settings: baseSettings,
          durationInput: "45",
          notificationInput: "10",
          pomodoroFocusInput: "30",
          pomodoroBreakInput: "7",
          backgroundRefreshIntervalInput: "30",
        },
        trainDelay: {
          trainDelayEnabled: true,
          monitoredLines: [
            { lineId: "yamanote", lineName: "山手線", company: "JR東日本" },
          ],
        },
        visibleFeatures: {
          journal: true,
          weeklyLog: true,
          calendar: true,
          statistics: true,
          pomodoro: true,
          worktracker: true,
          weightTracker: true,
          workoutTracker: true,
          meal: true,
          budget: true,
          shoppingList: true,
          weather: false,
          preset: true,
          todoLists: true,
          syncManagement: true,
          testMatrix: true,
          accountAdmin: true,
        },
      }),
    ).toEqual({
      ...baseSettings,
      defaultDurationMinutes: 45,
      defaultNotificationMinutes: 10,
      pomodoroFocusMinutes: 30,
      pomodoroBreakMinutes: 7,
      backgroundRefreshIntervalMinutes: 30,
      trainDelay: {
        enabled: true,
        monitoredLines: [
          { lineId: "yamanote", lineName: "山手線", company: "JR東日本" },
        ],
      },
      visibleFeatures: expect.objectContaining({ weather: false }),
    });
  });
});
