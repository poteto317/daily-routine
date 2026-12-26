import type { AppSettings } from "@/types/routine";
import type { VisibleFeaturesState } from "../state/featureVisibility";
import {
  buildUpdatedSettings,
  persistUpdatedSettings,
} from "../state/settingsPageStateActions";

describe("settingsPageStateActions", () => {
  const baseSettings: AppSettings = {
    defaultDurationMinutes: 30,
    defaultNotificationMinutes: 0,
    theme: "auto",
    swipeAction: "delete",
    pomodoroFocusMinutes: 25,
    pomodoroBreakMinutes: 5,
  };

  const visibleFeatures: VisibleFeaturesState = {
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
    weather: true,
    preset: true,
    todoLists: true,
    syncManagement: true,
    testMatrix: true,
    accountAdmin: true,
  };

  const buildArgs = {
    settings: baseSettings,
    durationInput: "45",
    notificationInput: "10",
    pomodoroFocusInput: "30",
    pomodoroBreakInput: "5",
    backgroundRefreshIntervalInput: "30",
    trainDelayEnabled: false,
    monitoredLines: [] as Parameters<
      typeof buildUpdatedSettings
    >[0]["monitoredLines"],
    visibleFeatures,
  };

  it("数値設定を範囲内なら settings に入れる", () => {
    expect(buildUpdatedSettings(buildArgs)?.defaultDurationMinutes).toBe(45);
  });

  it("不正な数値設定は settings を組み立てない", () => {
    expect(
      buildUpdatedSettings({ ...buildArgs, durationInput: "0" }),
    ).toBeNull();
    expect(
      buildUpdatedSettings({ ...buildArgs, durationInput: "abc" }),
    ).toBeNull();
  });

  it("5項目の設定値をまとめて組み立てる", () => {
    expect(buildUpdatedSettings(buildArgs)).toMatchObject({
      defaultDurationMinutes: 45,
      defaultNotificationMinutes: 10,
      pomodoroFocusMinutes: 30,
      pomodoroBreakMinutes: 5,
      backgroundRefreshIntervalMinutes: 30,
    });
  });

  it("いずれかが不正ならまとめて null を返す", () => {
    expect(
      buildUpdatedSettings({ ...buildArgs, notificationInput: "200" }),
    ).toBeNull();
  });

  it("保存用settingsを組み立てる", () => {
    expect(
      buildUpdatedSettings({
        settings: baseSettings,
        durationInput: "45",
        notificationInput: "10",
        pomodoroFocusInput: "30",
        pomodoroBreakInput: "5",
        backgroundRefreshIntervalInput: "30",
        trainDelayEnabled: true,
        monitoredLines: [
          {
            lineId: "yamanote",
            lineName: "山手線",
            company: "JR東日本",
          },
        ],
        visibleFeatures,
      }),
    ).toEqual({
      ...baseSettings,
      defaultDurationMinutes: 45,
      defaultNotificationMinutes: 10,
      pomodoroFocusMinutes: 30,
      pomodoroBreakMinutes: 5,
      backgroundRefreshIntervalMinutes: 30,
      trainDelay: {
        enabled: true,
        monitoredLines: [
          {
            lineId: "yamanote",
            lineName: "山手線",
            company: "JR東日本",
          },
        ],
      },
      visibleFeatures,
    });
  });

  it("不正入力があれば settings を組み立てない", () => {
    expect(
      buildUpdatedSettings({
        settings: baseSettings,
        durationInput: "0",
        notificationInput: "10",
        pomodoroFocusInput: "30",
        pomodoroBreakInput: "5",
        backgroundRefreshIntervalInput: "30",
        trainDelayEnabled: false,
        monitoredLines: [],
        visibleFeatures,
      }),
    ).toBeNull();
  });

  it("有効なsettingsだけ保存してテーマ適用する", () => {
    const saveSettings = jest.fn();
    const applyTheme = jest.fn();

    expect(
      persistUpdatedSettings({
        updatedSettings: baseSettings,
        saveSettings,
        applyTheme,
      }),
    ).toBe(true);
    expect(saveSettings).toHaveBeenCalledWith(baseSettings);
    expect(applyTheme).toHaveBeenCalledWith("auto");
  });

  it("null settings は保存しない", () => {
    const saveSettings = jest.fn();
    const applyTheme = jest.fn();

    expect(
      persistUpdatedSettings({
        updatedSettings: null,
        saveSettings,
        applyTheme,
      }),
    ).toBe(false);
    expect(saveSettings).not.toHaveBeenCalled();
    expect(applyTheme).not.toHaveBeenCalled();
  });
});
