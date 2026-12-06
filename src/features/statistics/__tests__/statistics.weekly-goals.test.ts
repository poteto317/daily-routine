import type {
  DailyHistory,
  MonthlyHistory,
  Routine,
  WeeklyGoal,
} from "@/types/routine";
import { calculateWeeklyGoalProgress } from "../statistics/weeklyGoals";

const goal = (
  targetPerWeek: number,
  startedAt = "2026-08-03T00:00:00+09:00",
): WeeklyGoal => ({ targetPerWeek, startedAt });

const routine = (id: string, weeklyGoal: WeeklyGoal = goal(2)): Routine => ({
  id,
  groupId: "exercise",
  weeklyGoal,
  title: "運動",
  startTime: "07:00",
  duration: 30,
  category: "health",
  daysOfWeek: [1],
  isCompleted: false,
  sortOrder: 0,
  createdAt: "2026-08-03T00:00:00+09:00",
  updatedAt: "2026-08-03T00:00:00+09:00",
});

const routines = [routine("exercise-mon"), routine("exercise-wed")];

/** グループに入っていないルーティン（保存済みデータと同じく groupId のキー自体を持たない） */
const ungroupedRoutine = (
  id: string,
  title: string,
  weeklyGoal: WeeklyGoal = goal(2),
): Routine => {
  const item: Routine = { ...routine(id, weeklyGoal), title };
  delete item.groupId;
  return item;
};

const historyEntry = (
  date: string,
  completedRoutineIds: string[],
  options: {
    sourceRoutines?: Routine[];
    includeGoal?: boolean;
  } = {},
): DailyHistory => {
  const sourceRoutines = options.sourceRoutines ?? routines;
  const includeGoal = options.includeGoal ?? true;

  return {
    date,
    completedRoutineIds,
    routineSnapshots: sourceRoutines.map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      startTime: item.startTime,
      ...(item.groupId ? { groupId: item.groupId } : {}),
      ...(includeGoal && item.weeklyGoal
        ? { weeklyGoal: { ...item.weeklyGoal } }
        : {}),
    })),
  };
};

const history = (...entries: DailyHistory[]): MonthlyHistory =>
  Object.fromEntries(entries.map((entry) => [entry.date, entry]));

describe("calculateWeeklyGoalProgress", () => {
  it("異なる3日で完了すると週3回の目標を達成する", () => {
    const threeDayGoal = goal(3, "2026-08-17T00:00:00+09:00");
    const threeDayRoutines = [
      routine("exercise-mon", threeDayGoal),
      routine("exercise-wed", threeDayGoal),
      routine("exercise-fri", threeDayGoal),
    ];

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T03:00:00+09:00"),
      today: new Date("2026-08-19T03:00:00+09:00"),
      routines: threeDayRoutines,
      history: history(
        historyEntry("2026-08-17", ["exercise-mon"], {
          sourceRoutines: threeDayRoutines,
        }),
        historyEntry("2026-08-18", ["exercise-wed"], {
          sourceRoutines: threeDayRoutines,
        }),
        historyEntry("2026-08-19", ["exercise-fri"], {
          sourceRoutines: threeDayRoutines,
        }),
      ),
    });

    expect(result).toEqual([
      expect.objectContaining({
        goalId: "exercise",
        title: "運動",
        targetPerWeek: 3,
        completedCount: 3,
        remainingCount: 0,
        isAchieved: true,
        currentStreak: 1,
        longestStreak: 1,
      }),
    ]);
  });

  it("同じ日の同一グループ完了は1回だけ数える", () => {
    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines,
      history: history(
        historyEntry("2026-08-18", ["exercise-mon", "exercise-wed"]),
      ),
    });

    expect(result[0]).toMatchObject({
      completedCount: 1,
      remainingCount: 1,
      isAchieved: false,
    });
  });

  it("進行中の未達週は直前までのストリークを切断しない", () => {
    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines,
      history: history(
        historyEntry("2026-08-03", ["exercise-mon"]),
        historyEntry("2026-08-05", ["exercise-wed"]),
        historyEntry("2026-08-10", ["exercise-mon"]),
        historyEntry("2026-08-12", ["exercise-wed"]),
        historyEntry("2026-08-17", ["exercise-mon"]),
      ),
    });

    expect(result[0]).toMatchObject({
      completedCount: 1,
      currentStreak: 2,
      longestStreak: 2,
    });
  });

  it("終了済みの未達週で現在ストリークを終了する", () => {
    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-17T12:00:00+09:00"),
      today: new Date("2026-08-24T12:00:00+09:00"),
      routines,
      history: history(
        historyEntry("2026-08-03", ["exercise-mon"]),
        historyEntry("2026-08-05", ["exercise-wed"]),
        historyEntry("2026-08-10", ["exercise-mon"]),
        historyEntry("2026-08-17", ["exercise-mon"]),
        historyEntry("2026-08-19", ["exercise-wed"]),
      ),
    });

    expect(result[0]).toMatchObject({ currentStreak: 1, longestStreak: 1 });
  });

  it("最長ストリークは未達週をまたがず最大の連続達成週数を返す", () => {
    const weekly = goal(1);
    const oneDayRoutines = [routine("exercise-mon", weekly)];
    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-31T12:00:00+09:00"),
      today: new Date("2026-08-31T12:00:00+09:00"),
      routines: oneDayRoutines,
      history: history(
        historyEntry("2026-08-03", ["exercise-mon"], {
          sourceRoutines: oneDayRoutines,
        }),
        historyEntry("2026-08-10", ["exercise-mon"], {
          sourceRoutines: oneDayRoutines,
        }),
        historyEntry("2026-08-24", ["exercise-mon"], {
          sourceRoutines: oneDayRoutines,
        }),
        historyEntry("2026-08-31", ["exercise-mon"], {
          sourceRoutines: oneDayRoutines,
        }),
      ),
    });

    expect(result[0]).toMatchObject({ currentStreak: 2, longestStreak: 2 });
  });

  it("目標変更後は新しい開始週より前の達成を数えない", () => {
    const changedGoal = goal(1, "2026-08-17T12:00:00+09:00");
    const changedRoutines = [routine("exercise-mon", changedGoal)];
    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-17T12:00:00+09:00"),
      today: new Date("2026-08-17T12:00:00+09:00"),
      routines: changedRoutines,
      history: history(
        historyEntry("2026-08-03", ["exercise-mon"]),
        historyEntry("2026-08-10", ["exercise-mon"]),
        historyEntry("2026-08-17", ["exercise-mon"], {
          sourceRoutines: changedRoutines,
        }),
      ),
    });

    expect(result[0]).toMatchObject({ currentStreak: 1, longestStreak: 1 });
  });

  it("日曜日を当週、翌月曜日を次週として扱う", () => {
    const sundayGoal = goal(2, "2026-08-17T00:00:00+09:00");
    const sundayRoutines = [routine("exercise-mon", sundayGoal)];
    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-23T12:00:00+09:00"),
      today: new Date("2026-08-23T12:00:00+09:00"),
      routines: sundayRoutines,
      history: history(
        historyEntry("2026-08-23", ["exercise-mon"], {
          sourceRoutines: sundayRoutines,
        }),
        historyEntry("2026-08-24", ["exercise-mon"], {
          sourceRoutines: sundayRoutines,
        }),
      ),
    });

    expect(result[0]?.completedCount).toBe(1);
  });

  it("JSTで日付が変わった直後もJST日付キーの週へ集計する", () => {
    const jstGoal = goal(1, "2026-08-16T15:00:00Z");
    const jstRoutines = [routine("exercise-mon", jstGoal)];
    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-16T15:30:00Z"),
      today: new Date("2026-08-16T15:30:00Z"),
      routines: jstRoutines,
      history: history(
        historyEntry("2026-08-17", ["exercise-mon"], {
          sourceRoutines: jstRoutines,
        }),
      ),
    });

    expect(result[0]).toMatchObject({ completedCount: 1, isAchieved: true });
  });

  it("削除済みルーティンを過去のsnapshotから集計する", () => {
    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-03T12:00:00+09:00"),
      today: new Date("2026-08-24T12:00:00+09:00"),
      routines: [],
      history: history(
        historyEntry("2026-08-03", ["exercise-mon"]),
        historyEntry("2026-08-05", ["exercise-wed"]),
      ),
    });

    expect(result[0]).toMatchObject({
      goalId: "exercise",
      completedCount: 2,
      isAchieved: true,
    });
  });

  it("削除済みルーティンは現在週のsnapshotに残っていても表示しない", () => {
    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines: [],
      history: history(
        historyEntry("2026-08-17", ["exercise-mon"]),
        historyEntry("2026-08-19", ["exercise-wed"]),
      ),
    });

    expect(result).toEqual([]);
  });

  it("壊れた週間目標は無視する", () => {
    const invalidRoutine = routine("invalid", {
      targetPerWeek: 0,
      startedAt: "invalid-date",
    });

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-17T12:00:00+09:00"),
      today: new Date("2026-08-17T12:00:00+09:00"),
      routines: [invalidRoutine],
      history: history(
        historyEntry("2026-08-17", ["invalid"], {
          sourceRoutines: [invalidRoutine],
        }),
      ),
    });

    expect(result).toEqual([]);
  });

  it("複数週の進捗とストリークを履歴1回の走査で集計する", () => {
    let traversalCount = 0;
    const trackedHistory = new Proxy(
      history(
        historyEntry("2026-08-03", ["exercise-mon"]),
        historyEntry("2026-08-05", ["exercise-wed"]),
        historyEntry("2026-08-10", ["exercise-mon"]),
        historyEntry("2026-08-12", ["exercise-wed"]),
        historyEntry("2026-08-17", ["exercise-mon"]),
      ),
      {
        ownKeys(target) {
          traversalCount += 1;
          return Reflect.ownKeys(target);
        },
      },
    );

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines,
      history: trackedHistory,
    });

    expect(result[0]).toMatchObject({
      completedCount: 1,
      currentStreak: 2,
      longestStreak: 2,
    });
    expect(traversalCount).toBe(1);
  });

  it("将来週を選んでもストリークは今日の週までで計算する", () => {
    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-09-07T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines,
      history: history(
        historyEntry("2026-08-03", ["exercise-mon"]),
        historyEntry("2026-08-05", ["exercise-wed"]),
        historyEntry("2026-08-10", ["exercise-mon"]),
        historyEntry("2026-08-12", ["exercise-wed"]),
        historyEntry("2026-08-17", ["exercise-mon"]),
        historyEntry("2026-08-19", ["exercise-wed"]),
      ),
    });

    expect(result[0]).toMatchObject({
      completedCount: 0,
      currentStreak: 3,
      longestStreak: 3,
    });
  });

  it("目標の開始週が今日の週より後なら、ストリークは 0 になる", () => {
    const futureGoalRoutine = routine(
      "exercise-mon",
      goal(2, "2026-08-31T00:00:00+09:00"),
    );

    const result = calculateWeeklyGoalProgress({
      // 選ぶ週（09-07 の週）は目標の開始週（08-31 の週）以後にする（前だと目標が表示されない）。
      // ストリークは今日の週（08-17 の週）までで数えるので、開始週より前で終わる
      selectedDate: new Date("2026-09-07T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines: [futureGoalRoutine],
      history: {},
    });

    expect(result).toEqual([
      {
        goalId: "exercise",
        title: "運動",
        targetPerWeek: 2,
        completedCount: 0,
        remainingCount: 2,
        isAchieved: false,
        currentStreak: 0,
        longestStreak: 0,
      },
    ]);
  });

  it("同名の目標はgoalIdで安定して並べる", () => {
    const sameTitleRoutines = [
      { ...routine("z-item"), groupId: "z-goal", title: "同名" },
      { ...routine("a-item"), groupId: "a-goal", title: "同名" },
    ];

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines: sameTitleRoutines,
      history: {},
    });

    expect(result.map(({ goalId }) => goalId)).toEqual(["a-goal", "z-goal"]);
  });

  it("過去週の同一目標は週内で最後のsnapshot定義を使う", () => {
    const firstDefinition = {
      ...routine("exercise-mon", goal(1)),
      title: "変更前",
    };
    const lastDefinition = {
      ...routine("exercise-wed", goal(3)),
      title: "変更後",
    };

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-05T12:00:00+09:00"),
      today: new Date("2026-08-24T12:00:00+09:00"),
      routines: [],
      history: history(
        historyEntry("2026-08-03", [], {
          sourceRoutines: [firstDefinition],
        }),
        historyEntry("2026-08-05", [], {
          sourceRoutines: [lastDefinition],
        }),
      ),
    });

    expect(result[0]).toMatchObject({
      goalId: "exercise",
      title: "変更後",
      targetPerWeek: 3,
    });
  });
});

describe("calculateWeeklyGoalProgress（グループに入っていないルーティン）", () => {
  it("グループに入っていないルーティンは自分の ID を目標にして、異なる 2 日の完了で達成する", () => {
    const stretch = ungroupedRoutine("r1", "ストレッチ");
    const exercise = routine("exercise-mon");
    // 対象でない snapshot を先に置く（snapshot を ID で探さず先頭を使う誤りを結果に出すため）
    const sourceRoutines = [exercise, stretch];

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines: [stretch, exercise],
      history: history(
        historyEntry("2026-08-17", ["r1", "exercise-mon"], { sourceRoutines }),
        historyEntry("2026-08-19", ["r1"], { sourceRoutines }),
      ),
    });

    expect(result).toEqual([
      {
        goalId: "r1",
        title: "ストレッチ",
        targetPerWeek: 2,
        completedCount: 2,
        remainingCount: 0,
        isAchieved: true,
        currentStreak: 1,
        longestStreak: 1,
      },
      {
        goalId: "exercise",
        title: "運動",
        targetPerWeek: 2,
        completedCount: 1,
        remainingCount: 1,
        isAchieved: false,
        currentStreak: 0,
        longestStreak: 0,
      },
    ]);
  });

  it("snapshot ではグループに入っていなかった完了も、今のルーティンのグループに数える", () => {
    const beforeGrouping = ungroupedRoutine("r1", "ストレッチ");
    const afterGrouping: Routine = { ...beforeGrouping, groupId: "g" };

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines: [afterGrouping],
      history: history(
        historyEntry("2026-08-17", ["r1"], {
          sourceRoutines: [beforeGrouping],
        }),
        historyEntry("2026-08-19", ["r1"], {
          sourceRoutines: [afterGrouping],
        }),
      ),
    });

    expect(result).toEqual([
      {
        goalId: "g",
        title: "ストレッチ",
        targetPerWeek: 2,
        completedCount: 2,
        remainingCount: 0,
        isAchieved: true,
        currentStreak: 1,
        longestStreak: 1,
      },
    ]);
  });

  it("グループに入っていない削除済みルーティンは、過去週を snapshot の ID と定義で集計する", () => {
    const deletedStretch = ungroupedRoutine("r1", "ストレッチ");
    const deletedYoga = ungroupedRoutine("r2", "ヨガ");
    // 対象でない snapshot を先に置く（snapshot を ID で探さず先頭を使う誤りを結果に出すため）
    const sourceRoutines = [deletedYoga, deletedStretch];

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-05T12:00:00+09:00"),
      today: new Date("2026-08-24T12:00:00+09:00"),
      routines: [],
      history: history(
        historyEntry("2026-08-03", ["r1"], { sourceRoutines }),
        historyEntry("2026-08-05", ["r1"], { sourceRoutines }),
      ),
    });

    expect(result).toEqual([
      {
        goalId: "r1",
        title: "ストレッチ",
        targetPerWeek: 2,
        completedCount: 2,
        remainingCount: 0,
        isAchieved: true,
        currentStreak: 1,
        longestStreak: 1,
      },
      {
        goalId: "r2",
        title: "ヨガ",
        targetPerWeek: 2,
        completedCount: 0,
        remainingCount: 2,
        isAchieved: false,
        currentStreak: 0,
        longestStreak: 0,
      },
    ]);
  });

  it("snapshot にも今のルーティンにも無い完了 ID は数えない", () => {
    const stretch = ungroupedRoutine("r1", "ストレッチ");

    const result = calculateWeeklyGoalProgress({
      selectedDate: new Date("2026-08-19T12:00:00+09:00"),
      today: new Date("2026-08-19T12:00:00+09:00"),
      routines: [stretch],
      history: history(
        historyEntry("2026-08-17", ["r1"], {
          sourceRoutines: [stretch],
        }),
        // r1 と別の日に置く（ghost を誤って r1 に数えたとき、同じ日の完了としてまとまらないように）
        historyEntry("2026-08-18", ["ghost"], {
          sourceRoutines: [stretch],
        }),
      ),
    });

    expect(result).toEqual([
      {
        goalId: "r1",
        title: "ストレッチ",
        targetPerWeek: 2,
        completedCount: 1,
        remainingCount: 1,
        isAchieved: false,
        currentStreak: 0,
        longestStreak: 0,
      },
    ]);
  });
});
