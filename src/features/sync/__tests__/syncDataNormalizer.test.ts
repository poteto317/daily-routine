import { SYNC_FEATURES } from "../sync/featureRegistry";
import type { SyncFeatureEntry } from "../sync/syncFeature";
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
} satisfies Record<keyof SyncPayload, unknown>;

const entryFor = (key: keyof SyncPayload): SyncFeatureEntry => {
  const entry = SYNC_FEATURES.find((item) => item.payloadKeys.includes(key));
  if (!entry) {
    throw new Error(`missing registry entry: ${key}`);
  }
  return entry;
};

const localSlice = (entry: SyncFeatureEntry): Record<string, unknown> =>
  Object.fromEntries(entry.payloadKeys.map((key) => [key, LOCAL[key]]));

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

describe("SYNC_FEATURES normalize", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLocalStorageValues();
  });

  it("各エントリは欠損フィールドをローカルの値にする", () => {
    // リモートに項目が存在しないのは、その機能を知らない古いバージョンの端末が
    // アップロードした場合がある。空で上書きするとローカルデータが消えてしまう。
    for (const entry of SYNC_FEATURES) {
      expect(entry.normalize({})).toEqual(localSlice(entry));
    }
  });

  it("リモートに値があればその値を採用し、別エントリの欠損はローカルを維持する", () => {
    const remoteRoutines = [routineFixture];

    expect(
      entryFor("routines").normalize({ routines: remoteRoutines }),
    ).toEqual({ routines: remoteRoutines });
    expect(
      entryFor("journalHistory").normalize({ routines: remoteRoutines }),
    ).toEqual({ journalHistory: LOCAL.journalHistory });
    expect(
      entryFor("weeklyLogHistory").normalize({ routines: remoteRoutines }),
    ).toEqual({ weeklyLogHistory: LOCAL.weeklyLogHistory });
    expect(entryFor("presets").normalize({ routines: remoteRoutines })).toEqual(
      {
        presets: LOCAL.presets,
      },
    );
  });

  it("リモートの weeklyLogHistory が null ならローカルの値を維持する", () => {
    expect(
      entryFor("weeklyLogHistory").normalize({
        weeklyLogHistory: null as unknown as undefined,
      }),
    ).toEqual({ weeklyLogHistory: LOCAL.weeklyLogHistory });
  });

  it("明示的な空配列/空オブジェクトはそのまま採用する（ユーザーが全削除した結果を尊重する）", () => {
    expect(entryFor("routines").normalize({ routines: [] })).toEqual({
      routines: [],
    });
    expect(entryFor("presets").normalize({ presets: [] })).toEqual({
      presets: [],
    });
    expect(
      entryFor("journalHistory").normalize({ journalHistory: {} }),
    ).toEqual({
      journalHistory: {},
    });
    expect(
      entryFor("weeklyLogHistory").normalize({ weeklyLogHistory: {} }),
    ).toEqual({ weeklyLogHistory: {} });
    expect(
      entryFor("workoutRecordHistory").normalize({ workoutRecordHistory: {} }),
    ).toEqual({
      workoutRecordHistory: {},
      workoutExercises: LOCAL.workoutExercises,
    });
  });

  describe("settings", () => {
    // settingsは単一オブジェクトの中に独立した設定項目が時期をずらして
    // 追加されていくため、丸ごと置き換えると古いバージョンが送ったsettingsで
    // 新しい設定項目のユーザー値が失われる。
    it("リモートに存在しない設定項目はローカルの値を維持する", () => {
      (settingsStorage.getSettings as jest.Mock).mockReturnValue({
        theme: "dark",
        backgroundRefreshIntervalMinutes: 60,
      });

      const settings = entryFor("settings").normalize({
        settings: { theme: "light" } as never,
      }).settings;
      if (!settings) {
        throw new Error("settings missing");
      }

      expect(settings).toEqual({
        theme: "light",
        backgroundRefreshIntervalMinutes: 60,
      });
    });

    it("リモートに存在する設定項目はリモートの値を採用する", () => {
      (settingsStorage.getSettings as jest.Mock).mockReturnValue({
        theme: "dark",
        defaultDurationMinutes: 30,
      });

      const settings = entryFor("settings").normalize({
        settings: { theme: "light", defaultDurationMinutes: 45 } as never,
      }).settings;
      if (!settings) {
        throw new Error("settings missing");
      }

      expect(settings).toEqual({
        theme: "light",
        defaultDurationMinutes: 45,
      });
    });

    it("settings自体が欠損していればローカルの値を維持する", () => {
      expect(entryFor("settings").normalize({}).settings).toEqual(
        LOCAL.settings,
      );
    });

    it("visibleFeaturesはキー単位でマージし、リモートに無いキーのローカル値を消さない", () => {
      // visibleFeaturesはネストしたオブジェクトの中に機能フラグが時期をずらして
      // 追加されていく。トップレベルのシャローマージだけだと、リモートが一部
      // キーのみ持つ場合にネスト全体が置き換わり、ローカル側の未知キーが消える。
      (settingsStorage.getSettings as jest.Mock).mockReturnValue({
        theme: "dark",
        visibleFeatures: { journal: true, budget: false },
      });

      const settings = entryFor("settings").normalize({
        settings: {
          theme: "light",
          visibleFeatures: { journal: false },
        } as never,
      }).settings;
      if (!settings) {
        throw new Error("settings missing");
      }

      expect(settings.visibleFeatures).toEqual({
        journal: false,
        budget: false,
      });
    });

    it("trainDelayはキー単位でマージし、リモートに無いキーのローカル値を消さない", () => {
      (settingsStorage.getSettings as jest.Mock).mockReturnValue({
        theme: "dark",
        trainDelay: { enabled: true, monitoredLines: [{ lineId: "l1" }] },
      });

      const settings = entryFor("settings").normalize({
        settings: { theme: "light", trainDelay: { enabled: false } } as never,
      }).settings;
      if (!settings) {
        throw new Error("settings missing");
      }

      expect(settings.trainDelay).toEqual({
        enabled: false,
        monitoredLines: [{ lineId: "l1" }],
      });
    });

    it("visibleFeatures/trainDelayがリモートに存在しなければローカルの値を維持する", () => {
      (settingsStorage.getSettings as jest.Mock).mockReturnValue({
        theme: "dark",
        visibleFeatures: { journal: true },
        trainDelay: { enabled: true, monitoredLines: [] },
      });

      const settings = entryFor("settings").normalize({
        settings: { theme: "light" } as never,
      }).settings;
      if (!settings) {
        throw new Error("settings missing");
      }

      expect(settings.visibleFeatures).toEqual({ journal: true });
      expect(settings.trainDelay).toEqual({
        enabled: true,
        monitoredLines: [],
      });
    });
  });

  it("ストレージへの書き込みは行わない（正規化のみを担う）", () => {
    for (const entry of SYNC_FEATURES) {
      entry.normalize({});
    }

    expect(routineStorage.saveRoutines).not.toHaveBeenCalled();
    expect(presetStorage.savePresets).not.toHaveBeenCalled();
    expect(journalStorage.saveJournalHistory).not.toHaveBeenCalled();
    expect(budgetStorage.saveBudgetData).not.toHaveBeenCalled();
    expect(todoStorage.saveTodoLists).not.toHaveBeenCalled();
  });
});
