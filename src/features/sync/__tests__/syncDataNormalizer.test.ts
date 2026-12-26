import {
  collectRegisteredSyncData,
  saveRegisteredSyncData,
} from "../sync/featureRegistry";
import type { SyncPayload } from "../sync/types";
import { routineFixture } from "./sync.test.fixtures";
import * as budgetStorage from "@/features/budget/storage";
import * as journalStorage from "@/features/journal/storage";
import * as mealStorage from "@/features/meal/storage";
import * as pomodoroStorage from "@/features/pomodoro/storage";
import * as presetStorage from "@/features/preset/storage";
import * as routineStorage from "@/features/routine/storage";
import * as settingsStorage from "@/features/settings/storage";
import * as todoStorage from "@/features/todo-lists/storage";
import * as weightTrackerStorage from "@/features/weight-tracker/storage";
import * as workTrackerStorage from "@/features/work-tracker/storage";
import * as workoutTrackerStorage from "@/features/workout-tracker/storage";

jest.mock("@/features/budget/storage");
jest.mock("@/features/journal/storage");
jest.mock("@/features/meal/storage");
jest.mock("@/features/pomodoro/storage");
jest.mock("@/features/preset/storage");
jest.mock("@/features/routine/storage");
jest.mock("@/features/settings/storage");
jest.mock("@/features/todo-lists/storage");
jest.mock("@/features/weight-tracker/storage");
jest.mock("@/features/work-tracker/storage");
jest.mock("@/features/workout-tracker/storage");

const LOCAL = {
  routines: [{ id: "local-r1" }],
  dailyProgress: { "2026-02-12": { date: "2026-02-12" } },
  dailyHistory: { "2026-02-12": { date: "2026-02-12" } },
  settings: { theme: "dark" },
  pomodoroHistory: { "2026-02-12": { completedPomodoros: 3 } },
  workSessionHistory: { "2026-02-12": [{ id: "local-s1" }] },
  workTemplates: [{ id: "local-t1" }],
  weightHistory: { "2026-02-12": { weight: 60 } },
  workoutRecordHistory: { "2026-02-12": [{ id: "local-w1" }] },
  workoutExercises: [{ id: "local-we1" }],
  journalHistory: { "2026-02-12": [{ id: "local-j1" }] },
  weeklyLogHistory: { "2026-02-09": { id: "local-wl1" } },
  budgetData: { expenses: { rent: 1 } },
  budgetCategories: [{ id: "local-bc1" }],
  budgetIncomeItems: [{ id: "local-bi1" }],
  budgetExpenseItems: [{ id: "local-be1" }],
  mealHistory: { "2026-02-12": [{ id: "local-m1" }] },
  presets: [{ id: "local-p1" }],
  todoLists: [{ id: "local-tl1" }],
  todoCategories: [{ id: "local-tc1" }],
  shoppingItems: [],
} satisfies Record<keyof SyncPayload, unknown>;

const mockLocalStorageValues = (): void => {
  (routineStorage.getRoutines as jest.Mock).mockReturnValue(LOCAL.routines);
  (routineStorage.getDailyProgress as jest.Mock).mockReturnValue(
    LOCAL.dailyProgress,
  );
  (routineStorage.getMonthlyHistory as jest.Mock).mockReturnValue(
    LOCAL.dailyHistory,
  );
  (settingsStorage.getSettings as jest.Mock).mockReturnValue(LOCAL.settings);
  (pomodoroStorage.getPomodoroHistory as jest.Mock).mockReturnValue(
    LOCAL.pomodoroHistory,
  );
  (workTrackerStorage.getWorkSessionHistory as jest.Mock).mockReturnValue(
    LOCAL.workSessionHistory,
  );
  (workTrackerStorage.getWorkTemplates as jest.Mock).mockReturnValue(
    LOCAL.workTemplates,
  );
  (weightTrackerStorage.getWeightHistory as jest.Mock).mockReturnValue(
    LOCAL.weightHistory,
  );
  (workoutTrackerStorage.getWorkoutRecordHistory as jest.Mock).mockReturnValue(
    LOCAL.workoutRecordHistory,
  );
  (workoutTrackerStorage.getWorkoutExercises as jest.Mock).mockReturnValue(
    LOCAL.workoutExercises,
  );
  (journalStorage.getJournalHistory as jest.Mock).mockReturnValue(
    LOCAL.journalHistory,
  );
  (journalStorage.getWeeklyLogHistory as jest.Mock).mockReturnValue(
    LOCAL.weeklyLogHistory,
  );
  (budgetStorage.getBudgetData as jest.Mock).mockReturnValue(LOCAL.budgetData);
  (budgetStorage.getBudgetCategories as jest.Mock).mockReturnValue(
    LOCAL.budgetCategories,
  );
  (budgetStorage.getBudgetIncomeItems as jest.Mock).mockReturnValue(
    LOCAL.budgetIncomeItems,
  );
  (budgetStorage.getBudgetExpenseItems as jest.Mock).mockReturnValue(
    LOCAL.budgetExpenseItems,
  );
  (mealStorage.getMealHistory as jest.Mock).mockReturnValue(LOCAL.mealHistory);
  (presetStorage.getPresets as jest.Mock).mockReturnValue(LOCAL.presets);
  (todoStorage.getTodoLists as jest.Mock).mockReturnValue(LOCAL.todoLists);
  (todoStorage.getTodoCategories as jest.Mock).mockReturnValue(
    LOCAL.todoCategories,
  );
};

describe("登録済み同期データの正規化", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLocalStorageValues();
  });

  it("収集したキー集合が SyncPayload のキーと一致する", () => {
    expect(Object.keys(collectRegisteredSyncData()).sort()).toEqual(
      Object.keys(LOCAL).sort(),
    );
  });

  it("各エントリは欠損フィールドをローカルの値にする", () => {
    // リモートに項目が存在しないのは、その機能を知らない古いバージョンの端末が
    // アップロードした場合がある。空で上書きするとローカルデータが消えてしまう。
    saveRegisteredSyncData({});

    expect(routineStorage.saveRoutines).toHaveBeenCalledWith(LOCAL.routines);
    expect(routineStorage.saveMonthlyHistory).toHaveBeenCalledWith(
      LOCAL.dailyHistory,
    );
    expect(settingsStorage.saveSettings).toHaveBeenCalledWith(LOCAL.settings);
    expect(pomodoroStorage.savePomodoroHistory).toHaveBeenCalledWith(
      LOCAL.pomodoroHistory,
    );
    expect(workTrackerStorage.saveWorkSessionHistory).toHaveBeenCalledWith(
      LOCAL.workSessionHistory,
    );
    expect(workTrackerStorage.saveWorkTemplates).toHaveBeenCalledWith(
      LOCAL.workTemplates,
    );
    expect(weightTrackerStorage.saveWeightHistory).toHaveBeenCalledWith(
      LOCAL.weightHistory,
    );
    expect(
      workoutTrackerStorage.saveWorkoutRecordHistory,
    ).toHaveBeenCalledWith(LOCAL.workoutRecordHistory);
    expect(workoutTrackerStorage.saveWorkoutExercises).toHaveBeenCalledWith(
      LOCAL.workoutExercises,
    );
    expect(journalStorage.saveJournalHistory).toHaveBeenCalledWith(
      LOCAL.journalHistory,
    );
    expect(journalStorage.saveWeeklyLogHistory).toHaveBeenCalledWith(
      LOCAL.weeklyLogHistory,
    );
    expect(budgetStorage.saveBudgetData).toHaveBeenCalledWith(LOCAL.budgetData);
    expect(budgetStorage.saveBudgetCategories).toHaveBeenCalledWith(
      LOCAL.budgetCategories,
    );
    expect(budgetStorage.saveBudgetIncomeItems).toHaveBeenCalledWith(
      LOCAL.budgetIncomeItems,
    );
    expect(budgetStorage.saveBudgetExpenseItems).toHaveBeenCalledWith(
      LOCAL.budgetExpenseItems,
    );
    expect(mealStorage.saveMealHistory).toHaveBeenCalledWith(LOCAL.mealHistory);
    expect(presetStorage.savePresets).toHaveBeenCalledWith(LOCAL.presets);
    expect(todoStorage.saveTodoLists).toHaveBeenCalledWith(LOCAL.todoLists);
    expect(todoStorage.saveTodoCategories).toHaveBeenCalledWith(
      LOCAL.todoCategories,
    );
    // dailyProgress は欠損も null も保存しない
    expect(routineStorage.saveDailyProgressForSync).not.toHaveBeenCalled();
  });

  it("リモートに値があればその値を採用し、別エントリの欠損はローカルを維持する", () => {
    const remoteRoutines = [routineFixture];

    saveRegisteredSyncData({ routines: remoteRoutines });

    expect(routineStorage.saveRoutines).toHaveBeenCalledWith(remoteRoutines);
    expect(journalStorage.saveJournalHistory).toHaveBeenCalledWith(
      LOCAL.journalHistory,
    );
    expect(journalStorage.saveWeeklyLogHistory).toHaveBeenCalledWith(
      LOCAL.weeklyLogHistory,
    );
    expect(presetStorage.savePresets).toHaveBeenCalledWith(LOCAL.presets);
  });

  it("リモートの weeklyLogHistory が null ならローカルの値を維持する", () => {
    saveRegisteredSyncData({
      weeklyLogHistory: null as unknown as undefined,
    });

    expect(journalStorage.saveWeeklyLogHistory).toHaveBeenCalledWith(
      LOCAL.weeklyLogHistory,
    );
  });

  it("明示的な空配列/空オブジェクトはそのまま採用する（ユーザーが全削除した結果を尊重する）", () => {
    saveRegisteredSyncData({
      routines: [],
      presets: [],
      journalHistory: {},
      weeklyLogHistory: {},
      workoutRecordHistory: {},
    });

    expect(routineStorage.saveRoutines).toHaveBeenCalledWith([]);
    expect(presetStorage.savePresets).toHaveBeenCalledWith([]);
    expect(journalStorage.saveJournalHistory).toHaveBeenCalledWith({});
    expect(journalStorage.saveWeeklyLogHistory).toHaveBeenCalledWith({});
    expect(
      workoutTrackerStorage.saveWorkoutRecordHistory,
    ).toHaveBeenCalledWith({});
    expect(workoutTrackerStorage.saveWorkoutExercises).toHaveBeenCalledWith(
      LOCAL.workoutExercises,
    );
  });

  describe("settings", () => {
    it("リモートに存在しない設定項目はローカルの値を維持する", () => {
      (settingsStorage.getSettings as jest.Mock).mockReturnValue({
        theme: "dark",
        backgroundRefreshIntervalMinutes: 60,
      });

      saveRegisteredSyncData({
        settings: { theme: "light" } as never,
      });

      expect(settingsStorage.saveSettings).toHaveBeenCalledWith({
        theme: "light",
        backgroundRefreshIntervalMinutes: 60,
      });
    });

    it("リモートに存在する設定項目はリモートの値を採用する", () => {
      (settingsStorage.getSettings as jest.Mock).mockReturnValue({
        theme: "dark",
        defaultDurationMinutes: 30,
      });

      saveRegisteredSyncData({
        settings: { theme: "light", defaultDurationMinutes: 45 } as never,
      });

      expect(settingsStorage.saveSettings).toHaveBeenCalledWith({
        theme: "light",
        defaultDurationMinutes: 45,
      });
    });

    it("settings自体が欠損していればローカルの値を維持する", () => {
      saveRegisteredSyncData({});

      expect(settingsStorage.saveSettings).toHaveBeenCalledWith(LOCAL.settings);
    });

    it("visibleFeaturesはキー単位でマージし、リモートに無いキーのローカル値を消さない", () => {
      (settingsStorage.getSettings as jest.Mock).mockReturnValue({
        theme: "dark",
        visibleFeatures: { journal: true, budget: false },
      });

      saveRegisteredSyncData({
        settings: {
          theme: "light",
          visibleFeatures: { journal: false },
        } as never,
      });

      expect(settingsStorage.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          visibleFeatures: { journal: false, budget: false },
        }),
      );
    });

    it("trainDelayはキー単位でマージし、リモートに無いキーのローカル値を消さない", () => {
      (settingsStorage.getSettings as jest.Mock).mockReturnValue({
        theme: "dark",
        trainDelay: { enabled: true, monitoredLines: [{ lineId: "l1" }] },
      });

      saveRegisteredSyncData({
        settings: { theme: "light", trainDelay: { enabled: false } } as never,
      });

      expect(settingsStorage.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          trainDelay: {
            enabled: false,
            monitoredLines: [{ lineId: "l1" }],
          },
        }),
      );
    });

    it("visibleFeatures/trainDelayがリモートに存在しなければローカルの値を維持する", () => {
      (settingsStorage.getSettings as jest.Mock).mockReturnValue({
        theme: "dark",
        visibleFeatures: { journal: true },
        trainDelay: { enabled: true, monitoredLines: [] },
      });

      saveRegisteredSyncData({
        settings: { theme: "light" } as never,
      });

      expect(settingsStorage.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          visibleFeatures: { journal: true },
          trainDelay: { enabled: true, monitoredLines: [] },
        }),
      );
    });
  });
});
