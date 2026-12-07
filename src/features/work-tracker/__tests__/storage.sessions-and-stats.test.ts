import {
  addWorkSession,
  deleteWorkSession,
  getAllWorkSessions,
  getSessionsByWorkName,
  getTemplateStats,
  getTodayWorkSessions,
  getWorkNameStats,
  updateWorkSession,
} from "../storage";
import {
  mockCalculateSessionStats,
  mockGetStorageItem,
  mockSetStorageItem,
  setupDefaultStorageMocks,
} from "./storage.test-utils";

jest.mock("@/lib/storage/core");

describe("work-tracker storage sessions/stats", () => {
  beforeEach(() => setupDefaultStorageMocks());

  it("add/update/deleteWorkSessionが当日履歴を更新する", () => {
    const history = {
      "2026-02-12": [
        {
          id: "s1",
          workTemplateId: "t1",
          workName: "設計",
          createdAt: "2026-02-12T09:00:00.000Z",
        },
      ],
    };
    mockGetStorageItem.mockReturnValue(history as never);

    addWorkSession({
      id: "s2",
      workTemplateId: "t1",
      workName: "実装",
      mood: "good",
      startTime: "2026-02-12T10:00:00.000Z",
      createdAt: "2026-02-12T10:00:00.000Z",
    } as never);

    updateWorkSession("s2", { notes: "集中できた" });
    deleteWorkSession("s1");

    const lastSaveCall = (mockSetStorageItem as jest.Mock).mock.calls.at(-1);
    expect(lastSaveCall[0]).toBe("work-sessions");
    expect(lastSaveCall[1]["2026-02-12"]).toEqual([
      expect.objectContaining({ id: "s2", notes: "集中できた" }),
    ]);
  });

  it("getTodayWorkSessions/getAllWorkSessions/getTemplateStatsが集計できる", () => {
    const history = {
      "2026-02-12": [
        {
          id: "s1",
          workTemplateId: "t1",
          workName: "設計",
          createdAt: "2026-02-12T09:00:00.000Z",
          duration: 120,
        },
      ],
      "2026-02-11": [
        {
          id: "s2",
          workTemplateId: "t1",
          workName: "実装",
          createdAt: "2026-02-11T09:00:00.000Z",
          duration: 180,
        },
      ],
    };
    mockGetStorageItem.mockReturnValue(history as never);
    mockCalculateSessionStats.mockReturnValue({
      count: 2,
      total: 300,
    } as never);

    const today = getTodayWorkSessions();
    const all = getAllWorkSessions();
    const stats = getTemplateStats("t1");

    expect(today).toHaveLength(1);
    expect(all[0].id).toBe("s1");
    expect(all[1].id).toBe("s2");
    expect(mockCalculateSessionStats).toHaveBeenCalledWith([120, 180]);
    expect(stats).toEqual({ count: 2, total: 300 });
  });
});

describe("work-tracker storage sessions/stats の境界と絞り込み", () => {
  beforeEach(() => setupDefaultStorageMocks());

  const session = (
    id: string,
    workName: string,
    createdAt: string,
    duration?: number,
  ) => ({
    id,
    workTemplateId: "t1",
    workName,
    createdAt,
    ...(duration === undefined ? {} : { duration }),
  });

  describe("今日の履歴の読み書き", () => {
    const yesterdaySession = () =>
      session("s1", "設計", "2026-02-11T09:00:00.000Z");
    const todaySession = () =>
      session("s2", "実装", "2026-02-12T09:00:00.000Z");

    it("今日の履歴が無い日に追加すると、今日の配列を作り、他の日はそのまま保存する", () => {
      mockGetStorageItem.mockReturnValue({
        "2026-02-11": [yesterdaySession()],
      } as never);

      addWorkSession(todaySession() as never);

      expect(mockSetStorageItem).toHaveBeenCalledTimes(1);
      expect(mockSetStorageItem).toHaveBeenLastCalledWith("work-sessions", {
        "2026-02-11": [yesterdaySession()],
        "2026-02-12": [todaySession()],
      });
    });

    it("今日の履歴がある日に追加すると、元の記録の後ろに足す", () => {
      const earlier = () => session("s0", "設計", "2026-02-12T08:00:00.000Z");
      mockGetStorageItem.mockReturnValue({
        "2026-02-12": [earlier()],
      } as never);

      addWorkSession(todaySession() as never);

      expect(mockSetStorageItem).toHaveBeenLastCalledWith("work-sessions", {
        "2026-02-12": [earlier(), todaySession()],
      });
    });

    // 偽物は同じオブジェクトを返すので、更新と削除は別のテストにして互いの書き換えに頼らない
    it.each([
      ["更新", () => updateWorkSession("s1", { notes: "前日のメモ" })],
      ["削除", () => deleteWorkSession("s1")],
    ])("今日の履歴が無い日の%sは、例外を投げず保存もしない", (_label, act) => {
      mockGetStorageItem.mockReturnValue({
        "2026-02-11": [yesterdaySession()],
      } as never);

      expect(act).not.toThrow();
      expect(mockSetStorageItem).not.toHaveBeenCalled();
    });

    // 前日の記録の ID も渡し、今日の配列だけを探す（全部の日を探して保存しない）ことを固定する
    it.each([
      ["どの日にも無い ID", "missing"],
      ["前日の記録の ID", "s1"],
    ])("今日の履歴に無い ID の更新は保存しない（%s）", (_label, id) => {
      mockGetStorageItem.mockReturnValue({
        "2026-02-11": [yesterdaySession()],
        "2026-02-12": [todaySession()],
      } as never);

      updateWorkSession(id, { notes: "メモ" });

      expect(mockSetStorageItem).not.toHaveBeenCalled();
    });

    it("今日の記録の既にある項目を更新すると、他の日はそのまま保存する", () => {
      mockGetStorageItem.mockReturnValue({
        "2026-02-11": [yesterdaySession()],
        "2026-02-12": [todaySession()],
      } as never);

      updateWorkSession("s2", { workName: "レビュー" });

      expect(mockSetStorageItem).toHaveBeenLastCalledWith("work-sessions", {
        "2026-02-11": [yesterdaySession()],
        "2026-02-12": [{ ...todaySession(), workName: "レビュー" }],
      });
    });

    it("前日の記録の ID を削除しても、前日の記録は残る（今の仕様）", () => {
      mockGetStorageItem.mockReturnValue({
        "2026-02-11": [yesterdaySession()],
        "2026-02-12": [todaySession()],
      } as never);

      deleteWorkSession("s1");

      expect(mockSetStorageItem).toHaveBeenLastCalledWith("work-sessions", {
        "2026-02-11": [yesterdaySession()],
        "2026-02-12": [todaySession()],
      });
    });

    it("今日の履歴が無ければ、今日の記録は空の配列", () => {
      mockGetStorageItem.mockReturnValue({
        "2026-02-11": [yesterdaySession()],
      } as never);

      expect(getTodayWorkSessions()).toEqual([]);
    });

    // 前日のキーを先に置き、最初の日の配列を返す誤りを見分ける
    it("今日の履歴があれば、今日の記録だけを返す", () => {
      mockGetStorageItem.mockReturnValue({
        "2026-02-11": [yesterdaySession()],
        "2026-02-12": [todaySession()],
      } as never);

      expect(getTodayWorkSessions()).toEqual([todaySession()]);
    });
  });

  describe("作業名での絞り込みと集計", () => {
    // 日付のキーを古い順に入れ、取り出した並びが期待（新しい順）の逆になるようにする
    const historyWithSimilarWorkNames = () => ({
      "2026-02-10": [
        session("a", "設計", "2026-02-10T09:00:00.000Z", 60),
        session("x", "基本設計", "2026-02-10T10:00:00.000Z", 30),
      ],
      "2026-02-11": [
        session("y", "設計レビュー", "2026-02-11T08:00:00.000Z", 45),
        session("b", "設計", "2026-02-11T09:00:00.000Z"),
      ],
      "2026-02-12": [session("c", "設計", "2026-02-12T09:00:00.000Z", 90)],
    });

    it("作業名が完全に一致する記録だけを新しい順に返す", () => {
      mockGetStorageItem.mockReturnValue(
        historyWithSimilarWorkNames() as never,
      );

      expect(getSessionsByWorkName("設計").map(({ id }) => id)).toEqual([
        "c",
        "b",
        "a",
      ]);
    });

    it("作業名の集計は、一致する記録の所要時間を新しい順に渡し、その結果を返す", () => {
      mockGetStorageItem.mockReturnValue(
        historyWithSimilarWorkNames() as never,
      );
      // setupDefaultStorageMocks は calculateSessionStats を置き直さないので、既存と違う値を決める
      mockCalculateSessionStats.mockReturnValue({
        count: 3,
        total: 150,
      } as never);

      expect(getWorkNameStats("設計")).toEqual({ count: 3, total: 150 });
      expect(mockCalculateSessionStats).toHaveBeenCalledWith([90, 0, 60]);
    });
  });
});
