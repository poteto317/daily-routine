import {
  addWorkSession,
  calculateTemplateStats,
  deleteWorkSession,
  getSessionsByTemplate,
  getTodayWorkSessions,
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

  it("add/deleteWorkSessionが当日履歴を更新する", () => {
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

    deleteWorkSession("s1");

    const lastSaveCall = (mockSetStorageItem as jest.Mock).mock.calls.at(-1);
    expect(lastSaveCall[0]).toBe("work-sessions");
    expect(lastSaveCall[1]["2026-02-12"]).toEqual([
      expect.objectContaining({ id: "s2", workName: "実装" }),
    ]);
  });

  it("getTodayWorkSessions/getSessionsByTemplate/calculateTemplateStatsが集計できる", () => {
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
    const templateSessions = getSessionsByTemplate().get("t1") ?? [];
    const stats = calculateTemplateStats(templateSessions);

    expect(today).toHaveLength(1);
    expect(templateSessions.map(({ id }) => id)).toEqual(["s1", "s2"]);
    expect(mockCalculateSessionStats).toHaveBeenCalledWith([120, 180]);
    expect(stats).toEqual({ count: 2, total: 300 });
  });
});

describe("work-tracker storage sessions/stats の境界と絞り込み", () => {
  beforeEach(() => setupDefaultStorageMocks());

  const session = (id: string, workName: string, createdAt: string) => ({
    id,
    workTemplateId: "t1",
    workName,
    createdAt,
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

    it("今日の履歴が無い日の削除は、例外を投げず保存もしない", () => {
      mockGetStorageItem.mockReturnValue({
        "2026-02-11": [yesterdaySession()],
      } as never);

      expect(() => deleteWorkSession("s1")).not.toThrow();
      expect(mockSetStorageItem).not.toHaveBeenCalled();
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

  describe("テンプレートごとの記録", () => {
    it("テンプレートごとに分け、日付をまたいで新しい順に並べる", () => {
      mockGetStorageItem.mockReturnValue({
        "2026-02-10": [session("a", "設計", "2026-02-10T09:00:00.000Z")],
        "2026-02-11": [
          {
            ...session("x", "実装", "2026-02-11T09:00:00.000Z"),
            workTemplateId: "t2",
          },
        ],
        "2026-02-12": [
          session("b", "設計", "2026-02-12T08:00:00.000Z"),
          session("c", "設計", "2026-02-12T09:00:00.000Z"),
        ],
      } as never);

      const byTemplate = getSessionsByTemplate();

      expect([...byTemplate.keys()]).toEqual(["t1", "t2"]);
      expect(byTemplate.get("t1")?.map(({ id }) => id)).toEqual([
        "c",
        "b",
        "a",
      ]);
      expect(byTemplate.get("t2")?.map(({ id }) => id)).toEqual(["x"]);
      expect(mockGetStorageItem).toHaveBeenCalledTimes(1);
    });

    it("履歴が無ければ空", () => {
      expect(getSessionsByTemplate().size).toBe(0);
    });

    it("配列でない日と、null の記録を除く", () => {
      const valid = session("a", "設計", "2026-02-10T09:00:00.000Z");
      mockGetStorageItem.mockReturnValue({
        "2026-02-08": null,
        "2026-02-09": { id: "broken" },
        "2026-02-10": [null, valid, "broken"],
      } as never);

      expect([...getSessionsByTemplate().values()]).toEqual([[valid]]);
    });
  });
});
